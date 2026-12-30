/**
 * Prepara la base de datos: crea las tablas y carga los datos de ejemplo.
 *   npm run setup      → solo si la base de datos está vacía
 *   npm run db:reset   → borra todo y la vuelve a crear
 */
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import pg from 'pg';
import { BACKEND_ROOT, EMBEDDED, config } from '../src/config.js';
import { startEmbeddedDb, stopEmbeddedDb } from '../src/embeddedDb.js';

const reset = process.argv.includes('--reset');

function demoPdf(file, title) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: 'A4', margin: 72 });
    const out = fs.createWriteStream(file);
    doc.pipe(out);
    doc.fontSize(18).text(title);
    doc.moveDown().fontSize(11).fillColor('#555').text('Documento de ejemplo generado para probar la plataforma en local.');
    doc.end();
    out.on('finish', resolve);
  });
}

async function canConnect() {
  const c = new pg.Client({ connectionString: config.databaseUrl });
  try {
    await c.connect();
    await c.end();
    return true;
  } catch {
    return false;
  }
}

async function main() {
  // Si el servidor ya está encendido (npm run dev), se reutiliza su PostgreSQL local.
  let ownDb = false;
  if (EMBEDDED.enabled && !(await canConnect())) {
    await startEmbeddedDb();
    ownDb = true;
  }
  const { pool, tx } = await import('../src/db.js');
  const { seed, DEMO_ACCOUNTS } = await import('../db/seed.js');

  const { rows } = await pool.query("SELECT to_regclass('public.requests') AS t");
  if (rows[0].t && !reset) {
    console.log('[setup] La base de datos ya está lista. Para borrarla y crearla de nuevo: npm run db:reset');
    await pool.end();
    if (ownDb) await stopEmbeddedDb();
    return;
  }

  const schema = fs.readFileSync(path.join(BACKEND_ROOT, 'db/schema.sql'), 'utf8');
  let summary;
  await tx(async (client) => {
    await client.query(schema);
    summary = await seed(client);
  });

  // Archivos de ejemplo de los expedientes de prueba
  fs.mkdirSync(config.uploadDir, { recursive: true });
  fs.copyFileSync(path.join(BACKEND_ROOT, 'db/demo-files/demo-foto.jpg'), path.join(config.uploadDir, 'demo-foto.jpg'));
  await demoPdf(path.join(config.uploadDir, 'demo-silabos.pdf'), 'Sílabos visados (ejemplo)');
  await demoPdf(path.join(config.uploadDir, 'demo-certificado.pdf'), 'Certificado de estudios de origen (ejemplo)');

  const issued = summary.filter((s) => s.verification).at(-1);
  console.log(`
[setup] Base de datos lista.

  Cuentas de prueba
  ─────────────────
  Estudiante      ${DEMO_ACCOUNTS.student.email}   ${DEMO_ACCOUNTS.student.password}
  Oficina         ${DEMO_ACCOUNTS.office.email}  ${DEMO_ACCOUNTS.office.password}   (Unidad de Trámite Documentario)
  Administración  ${DEMO_ACCOUNTS.admin.email}    ${DEMO_ACCOUNTS.admin.password}

  Otras oficinas: academicos@ · computo@ · escuela.informatica@ · facultad.fieeim@ · secretaria@ · posgrado@tupa.test  (${DEMO_ACCOUNTS.office.password})
  Código para probar la verificación: ${issued?.verification ?? '-'}

  Siguiente paso:  npm run dev   →  http://localhost:5173
`);
  await pool.end();
  if (ownDb) await stopEmbeddedDb();
}

main().catch(async (err) => {
  console.error('[setup] Error:', err?.message ?? err);
  await stopEmbeddedDb().catch(() => {});
  process.exit(1);
});
