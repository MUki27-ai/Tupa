import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db.js';
import { ah, HttpError } from '../middleware/errors.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { normalizePhone } from '../services/notifications.js';

const router = Router();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'production' ? 30 : 1000, // en local todos llegan por el mismo proxy
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espera unos minutos y vuelve a intentarlo.' },
});

const password = z
  .string()
  .min(8, 'Usa al menos 8 caracteres.')
  .regex(/[A-Za-z]/, 'Incluye al menos una letra.')
  .regex(/\d/, 'Incluye al menos un número.');

const registerSchema = z.object({
  full_name: z.string().trim().min(5, 'Escribe tus nombres y apellidos.').max(150),
  code: z.string().trim().regex(/^\d{6}$/, 'El código de estudiante tiene 6 dígitos.'),
  dni: z.string().trim().regex(/^\d{8}$/, 'El DNI tiene 8 dígitos.'),
  email: z.string().trim().toLowerCase().email('Escribe un correo válido.'),
  school: z.string().trim().min(3, 'Elige tu escuela profesional.').max(150),
  password,
});

function publicUser(u) {
  return {
    id: u.id, code: u.code, dni: u.dni, full_name: u.full_name, email: u.email, phone: u.phone,
    school: u.school, role: u.role, office_id: u.office_id, office_name: u.office_name ?? null,
  };
}

router.post(
  '/register',
  limiter,
  ah(async (req, res) => {
    const data = registerSchema.parse(req.body);
    const hash = await bcrypt.hash(data.password, 10);
    const { rows } = await query(
      `INSERT INTO users (full_name, code, dni, email, school, password_hash, role)
       VALUES ($1,$2,$3,$4,$5,$6,'student') RETURNING *`,
      [data.full_name, data.code, data.dni, data.email, data.school, hash],
    );
    await query('INSERT INTO notification_preferences (user_id) VALUES ($1)', [rows[0].id]);
    res.status(201).json({ token: signToken(rows[0]), user: publicUser(rows[0]) });
  }),
);

router.post(
  '/login',
  limiter,
  ah(async (req, res) => {
    const { email, password: pw } = z
      .object({ email: z.string().trim().toLowerCase().email('Escribe un correo válido.'), password: z.string().min(1, 'Escribe tu contraseña.') })
      .parse(req.body);
    const { rows } = await query(
      `SELECT u.*, o.name AS office_name FROM users u LEFT JOIN offices o ON o.id = u.office_id WHERE u.email = $1`,
      [email],
    );
    const user = rows[0];
    const ok = user && (await bcrypt.compare(pw, user.password_hash));
    if (!ok) throw new HttpError(401, 'El correo o la contraseña no coinciden.');
    if (!user.is_active) throw new HttpError(403, 'Tu cuenta está desactivada. Comunícate con la administración.');
    res.json({ token: signToken(user), user: publicUser(user) });
  }),
);

router.get('/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

router.get(
  '/me/preferences',
  requireAuth,
  ah(async (req, res) => {
    const { rows } = await query('SELECT * FROM notification_preferences WHERE user_id = $1', [req.user.id]);
    res.json({
      email: req.user.email,
      phone: req.user.phone,
      email_enabled: rows[0]?.email_enabled ?? true,
      whatsapp_enabled: rows[0]?.whatsapp_enabled ?? false,
      whatsapp_consent_at: rows[0]?.whatsapp_consent_at ?? null,
    });
  }),
);

router.put(
  '/me/preferences',
  requireAuth,
  ah(async (req, res) => {
    const data = z
      .object({
        email_enabled: z.boolean(),
        whatsapp_enabled: z.boolean(),
        phone: z.string().trim().optional().nullable(),
        whatsapp_consent: z.boolean().optional(),
      })
      .parse(req.body);
    let phone = req.user.phone;
    if (data.phone !== undefined) {
      if (data.phone && !normalizePhone(data.phone)) throw new HttpError(422, 'Escribe un celular de 9 dígitos que empiece con 9.');
      phone = data.phone ? data.phone.replace(/\D/g, '').slice(-9) : null;
      await query('UPDATE users SET phone = $1 WHERE id = $2', [phone, req.user.id]);
    }
    if (data.whatsapp_enabled && !phone) throw new HttpError(422, 'Para recibir avisos por WhatsApp, registra tu número de celular.');
    if (data.whatsapp_enabled && !data.whatsapp_consent) {
      throw new HttpError(422, 'Para activar WhatsApp necesitamos tu autorización para usar tu número.');
    }
    await query(
      `INSERT INTO notification_preferences (user_id, email_enabled, whatsapp_enabled, whatsapp_consent_at)
       VALUES ($1,$2,$3, CASE WHEN $3 THEN NOW() END)
       ON CONFLICT (user_id) DO UPDATE SET email_enabled = $2, whatsapp_enabled = $3,
         whatsapp_consent_at = CASE WHEN $3 THEN COALESCE(notification_preferences.whatsapp_consent_at, NOW()) END`,
      [req.user.id, data.email_enabled, data.whatsapp_enabled],
    );
    res.json({ ok: true, phone });
  }),
);

export default router;
