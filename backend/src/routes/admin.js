/** Módulos de mantenimiento: procedimientos TUPA, oficinas, usuarios y feriados. */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, tx } from '../db.js';
import { ah, HttpError } from '../middleware/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { RouteGraph } from '../core/routeGraph.js';
import { invalidateHolidays } from '../services/holidays.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

const id = z.coerce.number().int().positive();

// ---------------- Procedimientos ----------------
const procedureSchema = z.object({
  code: z.string().trim().min(3).max(20),
  name: z.string().trim().min(5, 'Escribe el nombre del procedimiento.').max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  category: z.string().trim().min(3, 'Elige una categoría.').max(60),
  cost: z.coerce.number().min(0, 'El costo no puede ser negativo.'),
  duration_days: z.coerce.number().int().min(1, 'El plazo es de al menos 1 día hábil.').max(365),
  approval_type: z.enum(['automatic', 'prior_evaluation']),
  legal_basis: z.string().trim().max(300).optional().nullable(),
  tupa_version: z.string().trim().max(30).default('2025'),
  is_active: z.boolean().default(true),
  requirements: z
    .array(
      z.object({
        id: id.optional(),
        description: z.string().trim().min(3, 'Describe el requisito.').max(300),
        kind: z.enum(['document', 'payment', 'auto_check']),
        is_required: z.boolean().default(true),
      }),
    )
    .default([]),
  route: z.array(id).min(1, 'Agrega al menos una oficina a la ruta.'),
});

router.get(
  '/procedures',
  ah(async (req, res) => {
    const { rows } = await query(
      `SELECT p.*,
              COALESCE((SELECT json_agg(json_build_object('id', q.id, 'description', q.description, 'kind', q.kind, 'is_required', q.is_required) ORDER BY q.position)
                 FROM requirements q WHERE q.procedure_id = p.id), '[]') AS requirements,
              COALESCE((SELECT json_agg(r.office_id ORDER BY r.step) FROM procedure_routes r WHERE r.procedure_id = p.id), '[]') AS route,
              (SELECT COUNT(*) FROM requests x WHERE x.procedure_id = p.id) AS requests_count
         FROM procedures p ORDER BY p.is_active DESC, p.name`,
    );
    res.json(rows);
  }),
);

async function saveProcedure(client, procId, data) {
  const graph = RouteGraph.fromSteps(data.route.map((office_id, i) => ({ step: i + 1, office_id })));
  if (new Set(data.route).size !== data.route.length || graph.hasCycle()) {
    throw new HttpError(422, 'La ruta no puede repetir oficinas.');
  }
  const keepIds = data.requirements.filter((r) => r.id).map((r) => r.id);
  // Se borran los requisitos quitados, salvo los que ya tienen archivos subidos (historial).
  await client.query(
    `DELETE FROM requirements WHERE procedure_id = $1 AND NOT (id = ANY($2::int[]))
       AND id NOT IN (SELECT requirement_id FROM request_documents WHERE requirement_id IS NOT NULL)`,
    [procId, keepIds],
  );
  // Los que quedan con historial pero ya no se piden pasan a ser opcionales.
  await client.query(
    'UPDATE requirements SET position = position + 1000, is_required = CASE WHEN id = ANY($2::int[]) THEN is_required ELSE FALSE END WHERE procedure_id = $1',
    [procId, keepIds],
  );
  for (const [i, r] of data.requirements.entries()) {
    if (r.id) {
      await client.query(
        'UPDATE requirements SET position = $1, description = $2, kind = $3, is_required = $4 WHERE id = $5 AND procedure_id = $6',
        [i + 1, r.description, r.kind, r.is_required, r.id, procId],
      );
    } else {
      await client.query(
        'INSERT INTO requirements (procedure_id, position, description, kind, is_required) VALUES ($1,$2,$3,$4,$5)',
        [procId, i + 1, r.description, r.kind, r.is_required],
      );
    }
  }
  await client.query('DELETE FROM procedure_routes WHERE procedure_id = $1', [procId]);
  for (const [i, officeId] of data.route.entries()) {
    await client.query('INSERT INTO procedure_routes (procedure_id, step, office_id) VALUES ($1,$2,$3)', [procId, i + 1, officeId]);
  }
}

router.post(
  '/procedures',
  ah(async (req, res) => {
    const data = procedureSchema.parse(req.body);
    const created = await tx(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO procedures (code, name, description, category, cost, duration_days, approval_type, legal_basis, tupa_version, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [data.code, data.name, data.description, data.category, data.cost, data.duration_days, data.approval_type, data.legal_basis, data.tupa_version, data.is_active],
      );
      await saveProcedure(client, rows[0].id, data);
      return rows[0];
    });
    res.status(201).json(created);
  }),
);

router.put(
  '/procedures/:id',
  ah(async (req, res) => {
    const pid = id.parse(req.params.id);
    const data = procedureSchema.parse(req.body);
    const updated = await tx(async (client) => {
      const { rows } = await client.query(
        `UPDATE procedures SET code=$1, name=$2, description=$3, category=$4, cost=$5, duration_days=$6, approval_type=$7,
                legal_basis=$8, tupa_version=$9, is_active=$10, updated_at=NOW() WHERE id=$11 RETURNING *`,
        [data.code, data.name, data.description, data.category, data.cost, data.duration_days, data.approval_type, data.legal_basis, data.tupa_version, data.is_active, pid],
      );
      if (!rows[0]) throw new HttpError(404, 'No encontramos ese procedimiento.');
      // Las nuevas solicitudes usan la ruta nueva; las que ya existen conservan su oficina actual.
      await saveProcedure(client, pid, data);
      return rows[0];
    });
    res.json(updated);
  }),
);

router.delete(
  '/procedures/:id',
  ah(async (req, res) => {
    // No se borra: se desactiva para conservar el historial de expedientes.
    const { rowCount } = await query('UPDATE procedures SET is_active = FALSE, updated_at = NOW() WHERE id = $1', [id.parse(req.params.id)]);
    if (!rowCount) throw new HttpError(404, 'No encontramos ese procedimiento.');
    res.json({ ok: true });
  }),
);

// ---------------- Oficinas ----------------
const officeSchema = z.object({
  name: z.string().trim().min(3, 'Escribe el nombre de la oficina.').max(150),
  short_name: z.string().trim().min(2, 'Escribe una abreviatura.').max(40),
  email: z.string().trim().email('Escribe un correo válido.').optional().nullable().or(z.literal('')),
  is_active: z.boolean().default(true),
});

router.get(
  '/offices',
  ah(async (req, res) => {
    const { rows } = await query(
      `SELECT o.*, (SELECT COUNT(*) FROM users u WHERE u.office_id = o.id) AS staff_count,
              (SELECT COUNT(*) FROM requests r WHERE r.current_office_id = o.id AND r.state IN ('under_review','derived','observed')) AS open_requests
         FROM offices o ORDER BY o.name`,
    );
    res.json(rows);
  }),
);

router.post(
  '/offices',
  ah(async (req, res) => {
    const d = officeSchema.parse(req.body);
    const { rows } = await query('INSERT INTO offices (name, short_name, email, is_active) VALUES ($1,$2,$3,$4) RETURNING *', [d.name, d.short_name, d.email || null, d.is_active]);
    res.status(201).json(rows[0]);
  }),
);

router.put(
  '/offices/:id',
  ah(async (req, res) => {
    const d = officeSchema.parse(req.body);
    const { rows } = await query('UPDATE offices SET name=$1, short_name=$2, email=$3, is_active=$4 WHERE id=$5 RETURNING *', [d.name, d.short_name, d.email || null, d.is_active, id.parse(req.params.id)]);
    if (!rows[0]) throw new HttpError(404, 'No encontramos esa oficina.');
    res.json(rows[0]);
  }),
);

// ---------------- Usuarios ----------------
const userSchema = z.object({
  full_name: z.string().trim().min(5, 'Escribe nombres y apellidos.').max(150),
  email: z.string().trim().toLowerCase().email('Escribe un correo válido.'),
  role: z.enum(['student', 'office', 'admin']),
  office_id: id.optional().nullable(),
  code: z.string().trim().regex(/^\d{6}$/, 'El código tiene 6 dígitos.').optional().nullable().or(z.literal('')),
  dni: z.string().trim().regex(/^\d{8}$/, 'El DNI tiene 8 dígitos.').optional().nullable().or(z.literal('')),
  school: z.string().trim().max(150).optional().nullable(),
  is_active: z.boolean().default(true),
  password: z.string().min(8, 'Usa al menos 8 caracteres.').optional().or(z.literal('')),
});

router.get(
  '/users',
  ah(async (req, res) => {
    const { rows } = await query(
      `SELECT u.id, u.code, u.dni, u.full_name, u.email, u.phone, u.school, u.role, u.office_id, u.is_active, u.created_at,
              o.name AS office_name
         FROM users u LEFT JOIN offices o ON o.id = u.office_id ORDER BY u.role, u.full_name`,
    );
    res.json(rows);
  }),
);

function checkUser(d) {
  if (d.role === 'office' && !d.office_id) throw new HttpError(422, 'Elige la oficina del usuario.');
}

router.post(
  '/users',
  ah(async (req, res) => {
    const d = userSchema.parse(req.body);
    checkUser(d);
    if (!d.password) throw new HttpError(422, 'Asigna una contraseña inicial.');
    const hash = await bcrypt.hash(d.password, 10);
    const { rows } = await query(
      `INSERT INTO users (full_name, email, role, office_id, code, dni, school, is_active, password_hash)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [d.full_name, d.email, d.role, d.role === 'office' ? d.office_id : null, d.code || null, d.dni || null, d.school || null, d.is_active, hash],
    );
    await query('INSERT INTO notification_preferences (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [rows[0].id]);
    res.status(201).json({ id: rows[0].id });
  }),
);

router.put(
  '/users/:id',
  ah(async (req, res) => {
    const uid = id.parse(req.params.id);
    const d = userSchema.parse(req.body);
    checkUser(d);
    if (uid === req.user.id && (!d.is_active || d.role !== 'admin')) {
      throw new HttpError(422, 'No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.');
    }
    const hash = d.password ? await bcrypt.hash(d.password, 10) : null;
    const { rowCount } = await query(
      `UPDATE users SET full_name=$1, email=$2, role=$3, office_id=$4, code=$5, dni=$6, school=$7, is_active=$8,
              password_hash = COALESCE($9, password_hash) WHERE id=$10`,
      [d.full_name, d.email, d.role, d.role === 'office' ? d.office_id : null, d.code || null, d.dni || null, d.school || null, d.is_active, hash, uid],
    );
    if (!rowCount) throw new HttpError(404, 'No encontramos ese usuario.');
    res.json({ ok: true });
  }),
);

// ---------------- Feriados ----------------
router.get(
  '/holidays',
  ah(async (req, res) => {
    const { rows } = await query('SELECT * FROM holidays ORDER BY holiday_date');
    res.json(rows);
  }),
);

router.post(
  '/holidays',
  ah(async (req, res) => {
    const d = z
      .object({
        holiday_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Elige una fecha.'),
        description: z.string().trim().min(3, 'Escribe el motivo del feriado.').max(120),
      })
      .parse(req.body);
    const { rows } = await query(
      'INSERT INTO holidays (holiday_date, description) VALUES ($1,$2) ON CONFLICT (holiday_date) DO UPDATE SET description = $2 RETURNING *',
      [d.holiday_date, d.description],
    );
    invalidateHolidays();
    res.status(201).json(rows[0]);
  }),
);

router.delete(
  '/holidays/:date',
  ah(async (req, res) => {
    await query('DELETE FROM holidays WHERE holiday_date = $1', [String(req.params.date)]);
    invalidateHolidays();
    res.json({ ok: true });
  }),
);

export default router;
