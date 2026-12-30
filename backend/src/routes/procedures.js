import { Router } from 'express';
import { query } from '../db.js';
import { ah, HttpError } from '../middleware/errors.js';
import { fuzzySearch } from '../core/fuzzySearch.js';

const router = Router();

/** Catálogo público del TUPA con búsqueda tolerante a errores (Levenshtein). */
router.get(
  '/',
  ah(async (req, res) => {
    const q = String(req.query.q ?? '').slice(0, 100);
    const category = req.query.category ? String(req.query.category) : null;
    const { rows } = await query(
      `SELECT p.id, p.code, p.name, p.description, p.category, p.cost, p.duration_days, p.approval_type,
              (SELECT o.name FROM procedure_routes r JOIN offices o ON o.id = r.office_id
                WHERE r.procedure_id = p.id ORDER BY r.step LIMIT 1) AS office_name,
              (SELECT COUNT(*) FROM requests x WHERE x.procedure_id = p.id) AS times_requested
         FROM procedures p
        WHERE p.is_active AND ($1::text IS NULL OR p.category = $1)
        ORDER BY p.name`,
      [category],
    );
    const results = fuzzySearch(q, rows, (p) => `${p.name} ${p.category} ${p.description ?? ''}`);
    res.json({ results, total: results.length });
  }),
);

router.get(
  '/categories',
  ah(async (req, res) => {
    const { rows } = await query(
      'SELECT category, COUNT(*) AS total FROM procedures WHERE is_active GROUP BY category ORDER BY category',
    );
    res.json(rows);
  }),
);

router.get(
  '/:code',
  ah(async (req, res) => {
    const { rows } = await query('SELECT * FROM procedures WHERE code = $1 AND is_active', [req.params.code]);
    const p = rows[0];
    if (!p) throw new HttpError(404, 'No encontramos ese procedimiento.');
    const [reqs, route] = await Promise.all([
      query('SELECT id, position, description, kind, is_required FROM requirements WHERE procedure_id = $1 ORDER BY position', [p.id]),
      query(
        `SELECT r.step, o.id AS office_id, o.name, o.short_name FROM procedure_routes r JOIN offices o ON o.id = r.office_id
          WHERE r.procedure_id = $1 ORDER BY r.step`,
        [p.id],
      ),
    ]);
    res.json({ ...p, requirements: reqs.rows, route: route.rows });
  }),
);

export default router;
