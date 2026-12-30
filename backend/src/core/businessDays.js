/**
 * Cálculo de plazos en días hábiles.
 *
 * Un día es hábil si no es sábado ni domingo y no pertenece al conjunto H de feriados.
 * Los plazos del TUPA se cuentan en días hábiles, así que el vencimiento de un
 * expediente es la fecha en la que se completan N días hábiles desde el inicio.
 */

/** Fecha local en formato YYYY-MM-DD (sin desfase de zona horaria). */
export function toISODate(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISODate(iso) {
  if (iso instanceof Date) return new Date(iso.getFullYear(), iso.getMonth(), iso.getDate());
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isBusinessDay(date, holidays = new Set()) {
  const d = parseISODate(date);
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return false;
  return !holidays.has(toISODate(d));
}

/** Suma n días hábiles a partir del día siguiente a `start`. */
export function addBusinessDays(start, n, holidays = new Set()) {
  const d = parseISODate(start);
  let added = 0;
  while (added < n) {
    d.setDate(d.getDate() + 1);
    if (isBusinessDay(d, holidays)) added++;
  }
  return toISODate(d);
}

/** Días hábiles transcurridos entre `from` (exclusivo) y `to` (inclusivo). Negativo si to < from. */
export function businessDaysBetween(from, to, holidays = new Set()) {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (a.getTime() === b.getTime()) return 0;
  const sign = b > a ? 1 : -1;
  const [lo, hi] = sign > 0 ? [a, b] : [b, a];
  let count = 0;
  const d = new Date(lo);
  while (d < hi) {
    d.setDate(d.getDate() + 1);
    if (isBusinessDay(d, holidays)) count++;
  }
  return sign * count;
}

/**
 * Semáforo del plazo:
 *  - 'overdue'  vencido
 *  - 'warning'  vence hoy o en 1 día hábil
 *  - 'ok'       a tiempo
 */
export function deadlineStatus(dueDate, today = new Date(), holidays = new Set()) {
  if (!dueDate) return 'none';
  const left = businessDaysBetween(today, dueDate, holidays);
  if (left < 0) return 'overdue';
  if (left <= 1) return 'warning';
  return 'ok';
}
