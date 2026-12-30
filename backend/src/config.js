import './env.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const BACKEND_ROOT = path.resolve(here, '..');

const env = process.env;

/** Si no hay DATABASE_URL, se usa la base de datos local incluida (embedded-postgres). */
export const EMBEDDED = {
  enabled: !env.DATABASE_URL || env.EMBEDDED_DB === 'true',
  port: Number(env.EMBEDDED_DB_PORT ?? 5544),
  user: 'tupa',
  password: 'tupa',
  database: 'tupa',
  dataDir: path.join(BACKEND_ROOT, '.pgdata'),
};

export const config = {
  env: env.NODE_ENV ?? 'development',
  port: Number(env.PORT ?? 4000),
  databaseUrl:
    env.DATABASE_URL ??
    `postgres://${EMBEDDED.user}:${EMBEDDED.password}@127.0.0.1:${EMBEDDED.port}/${EMBEDDED.database}`,
  databaseSsl: env.DATABASE_SSL === 'true',
  jwtSecret: env.JWT_SECRET ?? 'dev-only-cambia-esta-clave-jwt',
  sealSecret: env.SEAL_SECRET ?? 'dev-only-cambia-esta-clave-de-sellado',
  frontendUrl: env.FRONTEND_URL ?? 'http://localhost:5173',
  serveFrontend: env.SERVE_FRONTEND === 'true',
  uploadDir: path.resolve(BACKEND_ROOT, env.UPLOAD_DIR ?? 'uploads'),
  mail: {
    // console: muestra los correos en la terminal; smtp: los envía de verdad.
    mode: env.MAIL_MODE ?? 'console',
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT ?? 587),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.MAIL_FROM ?? 'Plataforma TUPA <no-responder@tupa.local>',
  },
  whatsapp: {
    // Con token e ID de número se usa la WhatsApp Cloud API; sin ellos, se simula.
    token: env.WHATSAPP_TOKEN,
    phoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    template: env.WHATSAPP_TEMPLATE,
    apiVersion: env.WHATSAPP_API_VERSION ?? 'v21.0',
  },
};

if (config.env === 'production') {
  for (const key of ['JWT_SECRET', 'SEAL_SECRET', 'DATABASE_URL']) {
    if (!env[key]) throw new Error(`Falta la variable de entorno ${key} en producción.`);
  }
}
