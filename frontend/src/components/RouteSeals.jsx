import { Check, Clock, FileCheck2, Inbox, PenLine, X } from 'lucide-react';

const TILTS = ['-7deg', '5deg', '-3deg', '8deg', '-5deg', '3deg'];
const toDate = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`) : new Date(d));
const short = (d) => toDate(d).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' }).replace('.', '');

/**
 * Ruta del expediente como una fila de sellos de goma, uno por oficina.
 * Cada sello refleja lo que pasó realmente en esa oficina según el historial.
 */
export function buildSeals(detail) {
  const { route, movements, state, current_office_id: current } = detail;
  const idx = route.findIndex((r) => r.office_id === current);
  const finished = state === 'issued' || state === 'approved';

  const seals = route.map((r, i) => {
    const derivedOut = movements.filter((m) => m.action === 'derive' && m.from_office_id === r.office_id).at(-1);
    const base = { key: `o${r.office_id}`, office: r.short_name ?? r.name, fullName: r.name };
    if (i < idx) return { ...base, status: 'done', note: 'Visto bueno', date: derivedOut?.created_at, Icon: Check };
    if (i > idx) return { ...base, status: 'pending', note: 'Por llegar', Icon: Clock };
    // Oficina actual
    if (finished) {
      const approved = movements.find((m) => m.action === 'approve');
      return { ...base, status: 'done', note: 'Aprobado', date: approved?.created_at, Icon: Check };
    }
    if (state === 'rejected') {
      const rej = movements.find((m) => m.action === 'reject');
      return { ...base, status: 'rejected', note: 'Denegado', date: rej?.created_at, Icon: X };
    }
    if (state === 'observed') return { ...base, status: 'observed', note: 'Observado', date: detail.paused_since, Icon: PenLine };
    if (state === 'registered') return { ...base, status: 'pending', note: 'Espera tu pago', Icon: Clock };
    if (state === 'derived') return { ...base, status: 'current', note: 'Por recibir', Icon: Inbox };
    return { ...base, status: 'current', note: 'En revisión', Icon: Inbox };
  });

  const issued = movements.find((m) => m.action === 'issue');
  seals.push({
    key: 'doc',
    office: 'Documento',
    fullName: 'Documento final con código QR',
    status: issued ? 'done' : state === 'rejected' ? 'pending' : 'pending',
    note: issued ? 'Emitido' : state === 'rejected' ? 'No se emite' : 'Al final',
    date: issued?.created_at,
    Icon: FileCheck2,
    final: true,
  });
  return seals;
}

export default function RouteSeals({ detail, animateKey }) {
  const seals = buildSeals(detail);
  return (
    <ol className="relative flex flex-col gap-5 sm:flex-row sm:gap-0" aria-label="Ruta del expediente por oficinas">
      {seals.map((s, i) => (
        <li key={s.key} className="relative flex items-center gap-4 sm:flex-1 sm:flex-col sm:items-center sm:gap-3 sm:text-center">
          {i < seals.length - 1 && (
            <span
              aria-hidden="true"
              className="absolute top-[4.75rem] left-[2.375rem] h-5 border-l-2 border-dotted border-line-strong sm:top-[2.375rem] sm:left-[calc(50%+2.9rem)] sm:h-0 sm:w-[calc(100%-5.8rem)] sm:border-t-2 sm:border-l-0"
            />
          )}
          <div
            className={`stamp stamp-${s.status} ${s.key === animateKey ? 'stamp-animate' : ''} shrink-0`}
            style={{ '--tilt': TILTS[i % TILTS.length] }}
            aria-hidden="true"
          >
            <div className="flex flex-col items-center leading-none">
              <s.Icon className="size-5" strokeWidth={2.4} />
              <span className="mt-1 font-serif text-[0.8rem] font-semibold">{s.date ? short(s.date) : '·'}</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="font-semibold leading-tight" title={s.fullName}>
              {s.office}
            </p>
            <p
              className={`text-sm ${
                s.status === 'done' ? 'text-visto' : s.status === 'observed' ? 'text-plazo' : s.status === 'rejected' ? 'text-lacre' : s.status === 'current' ? 'text-tinta-azul' : 'text-ink-faint'
              }`}
            >
              <span className="sr-only">{s.fullName}: </span>
              {s.note}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
