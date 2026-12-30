import { Router } from 'express';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { z } from 'zod';
import { query } from '../db.js';
import { ah, HttpError } from '../middleware/errors.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { upload, verifyUploadedFile, uploadedPath } from '../middleware/upload.js';
import {
  createRequest, confirmPayment, addDocument, resubmit, getRequestDetail, simulateBankPayment,
} from '../services/requests.js';
import { issuedDocumentPdf } from '../services/pdf.js';
import { STATE_LABELS } from '../core/automata.js';
import { deadlineStatus, businessDaysBetween, toISODate } from '../core/businessDays.js';
import { getHolidays } from '../services/holidays.js';

const router = Router();
router.use(requireAuth);

const id = z.coerce.number().int().positive();

/** El estudiante dueño, cualquier oficina por la que pase la ruta, o el administrador. */
async function loadVisible(req) {
  const detail = await getRequestDetail(id.parse(req.params.id));
  if (!detail) throw new HttpError(404, 'No encontramos ese expediente.');
  const u = req.user;
  const allowed =
    u.role === 'admin' ||
    (u.role === 'student' && detail.user_id === u.id) ||
    (u.role === 'office' && detail.route.some((s) => s.office_id === u.office_id));
  if (!allowed) throw new HttpError(403, 'No puedes ver este expediente.');
  return detail;
}

// Mis trámites
router.get(
  '/',
  requireRole('student'),
  ah(async (req, res) => {
    const holidays = await getHolidays();
    const { rows } = await query(
      `SELECT r.id, r.code, r.state, r.due_date, r.paused_since, r.created_at, r.finished_at, r.observation,
              p.name AS procedure_name, o.name AS office_name
         FROM requests r JOIN procedures p ON p.id = r.procedure_id JOIN offices o ON o.id = r.current_office_id
        WHERE r.user_id = $1 ORDER BY r.created_at DESC`,
      [req.user.id],
    );
    const today = toISODate(new Date());
    res.json(
      rows.map((r) => ({
        ...r,
        state_label: STATE_LABELS[r.state],
        deadline: r.finished_at ? 'done' : r.state === 'observed' ? 'paused' : deadlineStatus(r.due_date, new Date(), holidays),
        days_left: r.due_date && !r.finished_at ? businessDaysBetween(r.paused_since ?? today, r.due_date, holidays) : null,
      })),
    );
  }),
);

router.post(
  '/',
  requireRole('student'),
  ah(async (req, res) => {
    const data = z
      .object({ procedure_id: id, reason: z.string().trim().max(300).optional() })
      .parse(req.body);
    const r = await createRequest(req.user, { procedureId: data.procedure_id, reason: data.reason });
    res.status(201).json(await getRequestDetail(r.id));
  }),
);

router.get('/:id', ah(async (req, res) => res.json(await loadVisible(req))));

// Pago: el sistema valida el número de operación contra la recaudación.
router.post(
  '/:id/payment',
  requireRole('student'),
  ah(async (req, res) => {
    const { operation_number } = z
      .object({ operation_number: z.string().trim().regex(/^\d{6,12}$/, 'El número de operación tiene solo dígitos.') })
      .parse(req.body);
    await confirmPayment(req.user, id.parse(req.params.id), operation_number);
    res.json(await getRequestDetail(id.parse(req.params.id)));
  }),
);

// Generar un nuevo código si el anterior venció.
router.post(
  '/:id/payment/renew',
  requireRole('student'),
  ah(async (req, res) => {
    const rid = id.parse(req.params.id);
    const { rows } = await query(
      `SELECT p.* FROM payments p JOIN requests r ON r.id = p.request_id WHERE p.request_id = $1 AND r.user_id = $2`,
      [rid, req.user.id],
    );
    const p = rows[0];
    if (!p || p.status !== 'pending') throw new HttpError(409, 'Este trámite no tiene un pago pendiente.');
    const code = `TUPA-${Array.from(crypto.randomBytes(8), (b) => b % 10).join('')}`;
    await query(`UPDATE payments SET payment_code = $1, expires_at = NOW() + INTERVAL '72 hours' WHERE id = $2`, [code, p.id]);
    res.json(await getRequestDetail(rid));
  }),
);

router.post(
  '/:id/documents',
  requireRole('student'),
  upload.single('file'),
  verifyUploadedFile,
  ah(async (req, res) => {
    try {
      const requirementId = req.body.requirement_id ? id.parse(req.body.requirement_id) : null;
      const doc = await addDocument(req.user, id.parse(req.params.id), req.file, requirementId);
      res.status(201).json(doc);
    } catch (err) {
      fs.rmSync(req.file.path, { force: true });
      throw err;
    }
  }),
);

router.get(
  '/:id/documents/:docId',
  ah(async (req, res) => {
    const detail = await loadVisible(req);
    const { rows } = await query('SELECT * FROM request_documents WHERE id = $1 AND request_id = $2', [
      id.parse(req.params.docId),
      detail.id,
    ]);
    const doc = rows[0];
    if (!doc) throw new HttpError(404, 'No encontramos ese archivo.');
    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.file_name)}"`);
    res.sendFile(uploadedPath(doc.stored_name));
  }),
);

router.post(
  '/:id/resubmit',
  requireRole('student'),
  ah(async (req, res) => {
    const { comment } = z.object({ comment: z.string().trim().max(500).optional() }).parse(req.body ?? {});
    await resubmit(req.user, id.parse(req.params.id), comment);
    res.json(await getRequestDetail(id.parse(req.params.id)));
  }),
);

// Documento emitido en PDF con QR.
router.get(
  '/:id/certificate',
  ah(async (req, res) => {
    const detail = await loadVisible(req);
    const { rows } = await query('SELECT * FROM issued_documents WHERE request_id = $1', [detail.id]);
    if (!rows[0]) throw new HttpError(404, 'Este trámite todavía no tiene un documento emitido.');
    const pdf = await issuedDocumentPdf(detail, rows[0]);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${detail.code}.pdf"`);
    res.send(pdf);
  }),
);

export default router;

/** Pasarela de pago simulada: representa al banco o caja de la recaudación. */
export const paymentsRouter = Router();
paymentsRouter.post(
  '/simulate',
  requireAuth,
  ah(async (req, res) => {
    const { payment_code } = z
      .object({ payment_code: z.string().trim().toUpperCase().regex(/^TUPA-\d{8}$/, 'El código tiene el formato TUPA-12345678.') })
      .parse(req.body);
    res.status(201).json(await simulateBankPayment(payment_code));
  }),
);
paymentsRouter.get(
  '/:code',
  requireAuth,
  ah(async (req, res) => {
    const { rows } = await query(
      `SELECT p.payment_code, p.amount, p.status, p.expires_at, r.code AS request_code, pr.name AS procedure_name
         FROM payments p JOIN requests r ON r.id = p.request_id JOIN procedures pr ON pr.id = r.procedure_id
        WHERE p.payment_code = $1`,
      [String(req.params.code).toUpperCase()],
    );
    if (!rows[0]) throw new HttpError(404, 'Ese código de pago no existe.');
    res.json(rows[0]);
  }),
);
