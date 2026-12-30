import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { ah, HttpError } from '../middleware/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { MinHeap, inboxCompare } from '../core/priorityQueue.js';
import { STATE_LABELS, ACTIONS } from '../core/automata.js';
import { businessDaysBetween, deadlineStatus, toISODate } from '../core/businessDays.js';
import { getHolidays } from '../services/holidays.js';
import { officeAction, getRequestDetail } from '../services/requests.js';

const router = Router();
router.use(requireAuth, requireRole('office', 'admin'));

/** Plantillas de observación más comunes. */
export const OBSERVATION_TEMPLATES = [
  'La fotografía adjunta no cumple el fondo blanco. Sube una foto tamaño carné con fondo blanco.',
  'El documento adjunto no es legible. Sube una copia escaneada con buena resolución.',
  'Falta adjuntar uno de los requisitos del procedimiento.',
  'Los datos del documento no coinciden con los del solicitante.',
];

/**
 * Bandeja de la oficina ordenada con una cola de prioridad (min-heap):
 * primero lo que vence antes; los observados (que esperan al estudiante) al final.
 */
router.get(
  '/inbox',
  ah(async (req, res) => {
    const officeId = req.user.role === 'admin' && req.query.office ? Number(req.query.office) : req.user.office_id;
    const holidays = await getHolidays();
    const { rows } = await query(
      `SELECT r.id, r.code, r.state, r.due_date, r.paused_since, r.created_at, r.observation,
              p.name AS procedure_name, u.full_name AS applicant_name, u.code AS applicant_code
         FROM requests r
         JOIN procedures p ON p.id = r.procedure_id
         JOIN users u ON u.id = r.user_id
        WHERE ($1::int IS NULL OR r.current_office_id = $1)
          AND r.state IN ('under_review','derived','observed')`,
      [officeId ?? null],
    );
    const heap = MinHeap.from(rows, inboxCompare);
    const today = toISODate(new Date());
    const ordered = heap.drain().map((r) => ({
      ...r,
      state_label: STATE_LABELS[r.state],
      deadline: r.state === 'observed' ? 'paused' : deadlineStatus(r.due_date, new Date(), holidays),
      days_left: r.due_date ? businessDaysBetween(r.paused_since ?? today, r.due_date, holidays) : null,
    }));
    const counts = {
      pending: ordered.filter((r) => r.state !== 'observed').length,
      warning: ordered.filter((r) => r.deadline === 'warning').length,
      overdue: ordered.filter((r) => r.deadline === 'overdue').length,
      observed: ordered.filter((r) => r.state === 'observed').length,
    };
    const { rows: done } = await query(
      `SELECT COUNT(*) AS n FROM request_movements m JOIN requests r ON r.id = m.request_id
        WHERE m.created_at::date = CURRENT_DATE AND m.action IN ('approve','reject','issue','derive','observe')
          AND ($1::int IS NULL OR m.from_office_id = $1)`,
      [officeId ?? null],
    );
    res.json({ items: ordered, counts: { ...counts, handled_today: done[0].n } });
  }),
);

router.get('/templates', (req, res) => res.json(OBSERVATION_TEMPLATES));

router.get(
  '/offices',
  ah(async (req, res) => {
    const { rows } = await query('SELECT id, name, short_name FROM offices WHERE is_active ORDER BY name');
    res.json(rows);
  }),
);

router.post(
  '/requests/:id/action',
  ah(async (req, res) => {
    const rid = z.coerce.number().int().positive().parse(req.params.id);
    const data = z
      .object({
        action: z.enum([ACTIONS.OBSERVE, ACTIONS.DERIVE, ACTIONS.RECEIVE, ACTIONS.APPROVE, ACTIONS.REJECT, ACTIONS.ISSUE]),
        comment: z.string().trim().max(1000).optional(),
        to_office_id: z.coerce.number().int().positive().optional(),
      })
      .parse(req.body);
    const before = await getRequestDetail(rid);
    if (!before) throw new HttpError(404, 'No encontramos ese expediente.');
    await officeAction(req.user, rid, data.action, { comment: data.comment, toOfficeId: data.to_office_id });
    res.json(await getRequestDetail(rid));
  }),
);

export default router;
