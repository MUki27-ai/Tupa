import { config, EMBEDDED } from './config.js';
import { startEmbeddedDb, stopEmbeddedDb } from './embeddedDb.js';

async function main() {
  if (EMBEDDED.enabled) await startEmbeddedDb();
  const { createApp } = await import('./app.js');
  const { pool } = await import('./db.js');

  try {
    const { rows } = await pool.query("SELECT to_regclass('public.requests') AS t");
    if (!rows[0].t) {
      console.error('\n[db] La base de datos está vacía. Ejecuta primero:  npm run setup\n');
      process.exit(1);
    }
  } catch (err) {
    console.error(`\n[db] No se pudo conectar a PostgreSQL (${err.message}).`);
    console.error('     Revisa DATABASE_URL en .env, o bórrala para usar la base de datos local incluida.\n');
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`[api] API lista en http://localhost:${config.port}/api`);
    console.log(`[api] Correos: ${config.mail.mode === 'smtp' ? 'SMTP real' : 'se muestran en esta terminal'} · WhatsApp: ${config.whatsapp.token ? 'Cloud API' : 'simulado'}`);
  });

  const shutdown = async () => {
    server.close();
    await pool.end().catch(() => {});
    await stopEmbeddedDb().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch(async (err) => {
  console.error(err?.message ?? err);
  await stopEmbeddedDb().catch(() => {});
  process.exit(1);
});
