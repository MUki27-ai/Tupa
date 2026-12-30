import { query } from '../db.js';

let cache = null;
let cachedAt = 0;
const TTL = 5 * 60 * 1000;

/** Conjunto H de feriados (YYYY-MM-DD), con caché de 5 minutos. */
export async function getHolidays() {
  if (cache && Date.now() - cachedAt < TTL) return cache;
  const { rows } = await query('SELECT holiday_date FROM holidays');
  cache = new Set(rows.map((r) => r.holiday_date));
  cachedAt = Date.now();
  return cache;
}

export function invalidateHolidays() {
  cache = null;
}
