import pg from 'pg';
import { config } from './config.js';

// DATE se devuelve como texto 'YYYY-MM-DD' para no sufrir desfases de zona horaria.
pg.types.setTypeParser(1082, (v) => v);
// NUMERIC como número.
pg.types.setTypeParser(1700, (v) => Number(v));
// COUNT(*) (bigint) como número.
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl ? { rejectUnauthorized: false } : undefined,
  max: 10,
});

export const query = (text, params) => pool.query(text, params);

/** Ejecuta `fn` dentro de una transacción. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
