/** Reportes y estadísticas de trámites procesados. */
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { ah } from '../middleware/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { STATE_LABELS } from '../core/automata.js';

const router = Router();
router.use(requireAuth, requireRole('office', 'admin'));

const range = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function window(req) {
  const { from, to } = range.parse(req.query);
  const end = to ?? new Date().toISOString().slice(0, 10);
  const start = from ?? new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
  return [start, end];
}

router.get(
  '/summary',
  ah(async (req, res) => {
    const [from, to] = window(req);
    const p = [from, to];
    const where = `r.created_at::date BETWEEN $1 AND $2`;

    const [totals, byState, byOffice, byProcedure, byMonth, channels] = await Promise.all([
      query(
        `SELECT COUNT(*) AS received,
                COUNT(*) FILTER (WHERE r.state IN ('issued','rejected','approved')) AS finished,
                COUNT(*) FILTER (WHERE r.state IN ('under_review','derived','observed')) AS in_progress,
                COUNT(*) FILTER (WHERE r.state = 'registered') AS waiting_payment,
                COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM request_movements m WHERE m.request_id = r.id AND m.action = 'observe')) AS ever_observed,
                COUNT(*) FILTER (WHERE r.finished_at IS NOT NULL AND r.finished_at::date <= r.due_date) AS on_time,
                COUNT(*) FILTER (WHERE r.finished_at IS NOT NULL AND r.due_date IS NOT NULL) AS finished_with_deadline,
                ROUND(AVG(EXTRACT(EPOCH FROM (r.finished_at - r.created_at)) / 86400.0) FILTER (WHERE r.finished_at IS NOT NULL)::numeric, 1) AS avg_days
           FROM requests r WHERE ${where}`,
        p,
      ),
      query(`SELECT r.state, COUNT(*) AS total FROM requests r WHERE ${where} GROUP BY r.state ORDER BY total DESC`, p),
      query(
        `SELECT o.id, o.name, o.short_name,
                COUNT(r.id) FILTER (WHERE r.state IN ('under_review','derived','observed')) AS open,
                COUNT(r.id) FILTER (WHERE r.state IN ('under_review','derived') AND r.due_date < CURRENT_DATE) AS overdue,
                (SELECT COUNT(*) FROM request_movements m WHERE m.from_office_id = o.id AND m.action IN ('approve','reject','derive','observe','issue')
                   AND m.created_at::date BETWEEN $1 AND $2) AS handled,
                (SELECT ROUND(AVG(EXTRACT(EPOCH FROM (m2.created_at - m1.created_at)) / 86400.0)::numeric, 1)
                   FROM request_movements m1
                   JOIN LATERAL (SELECT created_at FROM request_movements m
                                  WHERE m.request_id = m1.request_id AND m.created_at > m1.created_at AND m.from_office_id = o.id
                                    AND m.action IN ('approve','reject','derive','observe')
                                  ORDER BY m.created_at LIMIT 1) m2 ON TRUE
                  WHERE m1.to_office_id = o.id AND m1.action IN ('confirm_payment','receive','resubmit')
                    AND m1.created_at::date BETWEEN $1 AND $2) AS avg_days
           FROM offices o LEFT JOIN requests r ON r.current_office_id = o.id
          WHERE o.is_active GROUP BY o.id ORDER BY o.name`,
        p,
      ),
      query(
        `SELECT pr.name, COUNT(*) AS total
           FROM requests r JOIN procedures pr ON pr.id = r.procedure_id WHERE ${where}
          GROUP BY pr.name ORDER BY total DESC LIMIT 8`,
        p,
      ),
      query(
        `SELECT to_char(date_trunc('month', r.created_at), 'YYYY-MM') AS month, COUNT(*) AS total
           FROM requests r WHERE ${where} GROUP BY 1 ORDER BY 1`,
        p,
      ),
      query(
        `SELECT n.channel, n.status, COUNT(*) AS total FROM notifications n
          WHERE n.channel <> 'in_app' AND n.created_at::date BETWEEN $1 AND $2 GROUP BY 1, 2 ORDER BY 1, 2`,
        p,
      ),
    ]);

    const t = totals.rows[0];
    res.json({
      range: { from, to },
      totals: {
        ...t,
        on_time_pct: t.finished_with_deadline ? Math.round((100 * t.on_time) / t.finished_with_deadline) : null,
        observed_pct: t.received ? Math.round((100 * t.ever_observed) / t.received) : null,
      },
      by_state: byState.rows.map((r) => ({ ...r, label: STATE_LABELS[r.state] })),
      by_office: byOffice.rows,
      by_procedure: byProcedure.rows,
      by_month: byMonth.rows,
      notifications: channels.rows,
    });
  }),
);

function csvCell(v) {
  const s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get(
  '/export.csv',
  ah(async (req, res) => {
    const [from, to] = window(req);
    const { rows } = await query(
      `SELECT r.code AS expediente, pr.name AS procedimiento, u.full_name AS solicitante, u.code AS codigo,
              r.state AS estado, o.name AS oficina_actual, r.created_at::date AS registrado, r.started_at AS inicio_plazo,
              r.due_date AS vence, r.finished_at::date AS terminado, r.paused_days AS dias_en_pausa
         FROM requests r JOIN procedures pr ON pr.id = r.procedure_id JOIN users u ON u.id = r.user_id
         JOIN offices o ON o.id = r.current_office_id
        WHERE r.created_at::date BETWEEN $1 AND $2 ORDER BY r.created_at`,
      [from, to],
    );
    const header = ['expediente', 'procedimiento', 'solicitante', 'codigo', 'estado', 'oficina_actual', 'registrado', 'inicio_plazo', 'vence', 'terminado', 'dias_en_pausa'];
    const lines = [header.join(',')].concat(
      rows.map((r) => header.map((h) => csvCell(h === 'estado' ? STATE_LABELS[r[h]] : r[h])).join(',')),
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="tramites_${from}_${to}.csv"`);
    res.send(`\uFEFF${lines.join('\n')}`);
  }),
);

export default router;
