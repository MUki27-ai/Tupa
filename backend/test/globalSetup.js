/**
 * Prepara una base de datos aparte para las pruebas (tupa_test), con el esquema y los datos de ejemplo.
 * Si no hay DATABASE_URL, usa el PostgreSQL local incluido; si ya está encendido (npm run dev), lo reutiliza.
 */
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import { BACKEND_ROOT, EMBEDDED } from '../src/config.js';

let started = null;

async function canConnect(url) {
  const c = new pg.Client({ connectionString: url });
  try {
    await c.connect();
    await c.end();
    return true;
  } catch {
    return false;
  }
}

export async function setup() {
  let adminUrl = process.env.DATABASE_URL;
  let testUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) {
    adminUrl = `postgres://${EMBEDDED.user}:${EMBEDDED.password}@127.0.0.1:${EMBEDDED.port}/${EMBEDDED.database}`;
    if (!(await canConnect(adminUrl))) {
      const { startEmbeddedDb } = await import('../src/embeddedDb.js');
      started = await startEmbeddedDb({ log: false });
    }
  }
  if (!testUrl) {
    const u = new URL(adminUrl);
    u.pathname = '/tupa_test';
    testUrl = u.toString();
    const admin = new pg.Client({ connectionString: adminUrl });
    await admin.connect();
    const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = 'tupa_test'");
    if (!rows.length) await admin.query('CREATE DATABASE tupa_test');
    await admin.end();
  }
  process.env.DATABASE_URL = testUrl;

  const client = new pg.Client({ connectionString: testUrl });
  await client.connect();
  await client.query(fs.readFileSync(path.join(BACKEND_ROOT, 'db/schema.sql'), 'utf8'));
  const { seed } = await import('../db/seed.js');
  await seed(client, { log: () => {} });
  await client.end();
  fs.mkdirSync(path.join(BACKEND_ROOT, 'test/.uploads'), { recursive: true });
}

export async function teardown() {
  fs.rmSync(path.join(BACKEND_ROOT, 'test/.uploads'), { recursive: true, force: true });
  if (started) {
    const { stopEmbeddedDb } = await import('../src/embeddedDb.js');
    await stopEmbeddedDb();
  }
}
