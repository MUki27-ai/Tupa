/**
 * Base de datos PostgreSQL local incluida en el proyecto (embedded-postgres).
 * Permite probar todo con `npm run setup` y `npm run dev` sin instalar PostgreSQL.
 * Si defines DATABASE_URL en .env, se usa tu propio servidor y esto no se ejecuta.
 */
import fs from 'node:fs';
import path from 'node:path';
import { EMBEDDED } from './config.js';

let instance = null;
const logs = [];

function explain(err) {
  const tail = logs.join('').trim().split('\n').slice(-15).join('\n');
  const hints = [];
  if (/already in use/i.test(tail)) {
    hints.push(`El puerto ${EMBEDDED.port} está ocupado. Cierra el otro "npm run dev" o crea un .env con EMBEDDED_DB_PORT=5545.`);
  }
  if (/lock file .* already exists|another server might be running/i.test(tail)) {
    hints.push('Ya hay un PostgreSQL de este proyecto encendido (otra terminal con npm run dev). Ciérrala primero.');
  }
  if (/root/i.test(tail) || process.getuid?.() === 0) hints.push('No ejecutes el proyecto con sudo ni como root.');
  return new Error(
    `No se pudo iniciar el PostgreSQL local.${err?.message ? ` ${err.message}` : ''}\n` +
      (hints.length ? `${hints.join('\n')}\n` : '') +
      (tail ? `Últimas líneas de PostgreSQL:\n${tail}\n` : '') +
      'Si no se resuelve, borra la carpeta backend/.pgdata y ejecuta otra vez npm run setup.',
  );
}

export async function startEmbeddedDb({ log = true } = {}) {
  if (!EMBEDDED.enabled) return null;
  if (instance) return instance;

  let EmbeddedPostgres;
  try {
    ({ default: EmbeddedPostgres } = await import('embedded-postgres'));
  } catch {
    throw new Error(
      'No se encontró embedded-postgres. Ejecuta "npm install" o define DATABASE_URL en .env con tu propio PostgreSQL.',
    );
  }

  // El socket Unix va dentro de .pgdata: así no depende de /tmp ni de /run/postgresql.
  const socketDir = path.join(EMBEDDED.dataDir, 'socket');
  const pg = new EmbeddedPostgres({
    databaseDir: EMBEDDED.dataDir,
    user: EMBEDDED.user,
    password: EMBEDDED.password,
    port: EMBEDDED.port,
    persistent: true,
    postgresFlags: ['-c', `unix_socket_directories=${socketDir}`, '-c', 'listen_addresses=127.0.0.1'],
    onLog: (m) => logs.push(String(m)),
    onError: (m) => logs.push(String(m?.message ?? m)),
  });

  try {
    const fresh = !fs.existsSync(path.join(EMBEDDED.dataDir, 'PG_VERSION'));
    if (fresh) {
      if (log) console.log('[db] Creando la base de datos local por primera vez…');
      await pg.initialise();
    }
    fs.mkdirSync(socketDir, { recursive: true });
    await pg.start();
    if (fresh) await pg.createDatabase(EMBEDDED.database);
  } catch (err) {
    throw explain(err);
  }
  if (log) console.log(`[db] PostgreSQL local activo en el puerto ${EMBEDDED.port}`);

  instance = pg;
  return pg;
}

export async function stopEmbeddedDb() {
  if (instance) {
    await instance.stop();
    instance = null;
  }
}
