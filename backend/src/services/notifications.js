/**
 * Avisos automáticos del estado del trámite.
 *
 * Cada cambio de estado genera un aviso dentro de la plataforma y, según las
 * preferencias del usuario, por correo y por WhatsApp.
 *  - Correo: Nodemailer. Con MAIL_MODE=console se muestra en la terminal (modo local).
 *  - WhatsApp: WhatsApp Cloud API de Meta. Sin token configurado se simula y queda registrado.
 */
import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { query } from '../db.js';

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  transporter =
    config.mail.mode === 'smtp'
      ? nodemailer.createTransport({
          host: config.mail.host,
          port: config.mail.port,
          secure: config.mail.secure,
          auth: config.mail.user ? { user: config.mail.user, pass: config.mail.pass } : undefined,
        })
      : nodemailer.createTransport({ jsonTransport: true });
  return transporter;
}

const quiet = () => process.env.NODE_ENV === 'test' || process.env.QUIET_NOTIFICATIONS === 'true';

function emailHtml({ title, message, link }) {
  return `<!doctype html><html lang="es"><body style="margin:0;background:#f3f4f1;font-family:Arial,Helvetica,sans-serif;color:#16202a">
  <div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #dcd9d0">
    <div style="background:#16202a;color:#ffffff;padding:16px 24px;font-size:15px;font-weight:bold">Plataforma TUPA · UNSAAC</div>
    <div style="padding:24px">
      <h1 style="font-size:19px;margin:0 0 12px">${escapeHtml(title)}</h1>
      <p style="font-size:15px;line-height:1.55;margin:0 0 20px">${escapeHtml(message)}</p>
      ${link ? `<a href="${link}" style="display:inline-block;background:#9e1b32;color:#ffffff;text-decoration:none;padding:11px 18px;font-weight:bold">Ver mi trámite</a>` : ''}
    </div>
    <div style="padding:14px 24px;font-size:12px;color:#5c6670;border-top:1px solid #dcd9d0">Recibes este aviso porque lo activaste en tus preferencias. Puedes desactivarlo desde «Avisos».</div>
  </div></body></html>`;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

async function sendEmail(to, { title, message, link }) {
  const info = await getTransporter().sendMail({
    from: config.mail.from,
    to,
    subject: title,
    text: `${message}${link ? `\n\nVer mi trámite: ${link}` : ''}`,
    html: emailHtml({ title, message, link }),
  });
  if (config.mail.mode !== 'smtp' && !quiet()) {
    console.log(`\n[correo] Para: ${to}\n         Asunto: ${title}\n         ${message}${link ? `\n         ${link}` : ''}\n`);
  }
  return info;
}

/** Normaliza un celular peruano a formato internacional sin "+": 51XXXXXXXXX. */
export function normalizePhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (/^9\d{8}$/.test(digits)) return `51${digits}`;
  if (/^519\d{8}$/.test(digits)) return digits;
  return null;
}

async function sendWhatsApp(phone, { title, message }) {
  const to = normalizePhone(phone);
  if (!to) throw new Error('Número de celular no válido');
  const { token, phoneNumberId, template, apiVersion } = config.whatsapp;
  if (!token || !phoneNumberId) {
    if (!quiet()) console.log(`\n[whatsapp simulado] Para: +${to}\n         *${title}*\n         ${message}\n`);
    return { simulated: true };
  }
  // Fuera de una conversación abierta, Meta exige una plantilla aprobada.
  const body = template
    ? {
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: {
          name: template,
          language: { code: 'es' },
          components: [{ type: 'body', parameters: [{ type: 'text', text: `${title}. ${message}`.slice(0, 1000) }] }],
        },
      }
    : { messaging_product: 'whatsapp', to, type: 'text', text: { body: `*${title}*\n${message}` } };

  const res = await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`WhatsApp API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return { simulated: false };
}

async function record(userId, requestId, channel, title, message, status, error = null) {
  await query(
    `INSERT INTO notifications (user_id, request_id, channel, title, message, status, error, sent_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [userId, requestId, channel, title, message, status, error, status === 'failed' || status === 'queued' ? null : new Date()],
  );
}

/**
 * Envía un aviso por todos los canales activos del usuario.
 * Nunca lanza error: si un canal falla, queda registrado como 'failed'.
 */
export async function notify(userId, requestId, payload) {
  try {
    await deliver(userId, requestId, payload);
  } catch (err) {
    console.error('[avisos] No se pudo registrar el aviso:', err.message);
  }
}

async function deliver(userId, requestId, { title, message }) {
  const { rows } = await query(
    `SELECT u.email, u.phone, COALESCE(p.email_enabled, TRUE) AS email_enabled,
            COALESCE(p.whatsapp_enabled, FALSE) AS whatsapp_enabled
       FROM users u LEFT JOIN notification_preferences p ON p.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  const user = rows[0];
  if (!user) return;
  const link = requestId ? `${config.frontendUrl}/mis-tramites/${requestId}` : null;

  await record(userId, requestId, 'in_app', title, message, 'sent');

  if (user.email_enabled) {
    try {
      await sendEmail(user.email, { title, message, link });
      await record(userId, requestId, 'email', title, message, config.mail.mode === 'smtp' ? 'sent' : 'simulated');
    } catch (err) {
      await record(userId, requestId, 'email', title, message, 'failed', err.message);
    }
  }

  if (user.whatsapp_enabled && user.phone) {
    try {
      const r = await sendWhatsApp(user.phone, { title, message });
      await record(userId, requestId, 'whatsapp', title, message, r.simulated ? 'simulated' : 'sent');
    } catch (err) {
      await record(userId, requestId, 'whatsapp', title, message, 'failed', err.message);
    }
  }
}
