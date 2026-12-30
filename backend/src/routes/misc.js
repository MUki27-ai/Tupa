import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { config } from '../config.js';
import { ah, HttpError } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { verifySeal } from '../core/integrity.js';

/** Avisos dentro de la plataforma e historial de envíos por canal. */
export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

notificationsRouter.get(
  '/',
  ah(async (req, res) => {
    const { rows } = await query(
      `SELECT n.id, n.request_id, n.title, n.message, n.is_read, n.created_at, r.code AS request_code
         FROM notifications n LEFT JOIN requests r ON r.id = n.request_id
        WHERE n.user_id = $1 AND n.channel = 'in_app' ORDER BY n.created_at DESC, n.id DESC LIMIT 50`,
      [req.user.id],
    );
    const { rows: unread } = await query(
      `SELECT COUNT(*) AS n FROM notifications WHERE user_id = $1 AND channel = 'in_app' AND NOT is_read`,
      [req.user.id],
    );
    const { rows: deliveries } = await query(
      `SELECT channel, status, title, created_at FROM notifications
        WHERE user_id = $1 AND channel <> 'in_app' ORDER BY created_at DESC, id DESC LIMIT 20`,
      [req.user.id],
    );
    res.json({ items: rows, unread: unread[0].n, deliveries });
  }),
);

notificationsRouter.post(
  '/read',
  ah(async (req, res) => {
    const { ids } = z.object({ ids: z.array(z.number().int()).optional() }).parse(req.body ?? {});
    if (ids?.length) {
      await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1 AND id = ANY($2)', [req.user.id, ids]);
    } else {
      await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [req.user.id]);
    }
    res.json({ ok: true });
  }),
);

/** Verificación pública de documentos emitidos (sin cuenta). */
export const verifyRouter = Router();
verifyRouter.get(
  '/:code',
  ah(async (req, res) => {
    const code = String(req.params.code).trim().toUpperCase();
    if (!/^UNSAAC-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/.test(code)) {
      throw new HttpError(422, 'El código tiene el formato UNSAAC-XXXX-XXXX-XXXX.');
    }
    const { rows } = await query(
      `SELECT d.*, r.code AS request_code, o.name AS office_name
         FROM issued_documents d JOIN requests r ON r.id = d.request_id JOIN offices o ON o.id = r.current_office_id
        WHERE d.verification_code = $1`,
      [code],
    );
    const d = rows[0];
    if (!d) return res.json({ found: false });
    const { valid } = verifySeal(d, d, config.sealSecret);
    res.json({
      found: true,
      valid,
      verification_code: d.verification_code,
      request_code: d.request_code,
      procedure_name: d.procedure_name,
      holder_name: d.holder_name,
      office_name: d.office_name,
      issued_at: d.issued_at,
      sha256: d.sha256,
    });
  }),
);
