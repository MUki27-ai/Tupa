import { useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Loading, PageHeader, Spinner, useFetch } from '../components/ui.jsx';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const monthLabel = (m) => {
  const [y, mm] = m.split('-').map(Number);
  return `${MONTHS[mm - 1]} ${String(y).slice(2)}`;
};
const iso = (d) => d.toISOString().slice(0, 10);

/** Columnas verticales con tooltip al pasar el mouse o enfocar. */
function Columns({ data, label }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...data.map((d) => d.total));
  return (
    <figure>
      <div className="relative flex h-52 items-end gap-[2px] border-b border-line-strong" role="img" aria-label={label}>
        {[0.5, 1].map((t) => (
          <span key={t} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-line" style={{ bottom: `${t * 100}%` }} aria-hidden="true">
            <span className="absolute -top-2.5 -left-0.5 -translate-x-full pr-2 text-xs text-ink-faint">{Math.round(max * t)}</span>
          </span>
        ))}
        {data.map((d, i) => (
          <button
            key={d.month}
            type="button"
            className="group relative flex h-full flex-1 items-end justify-center focus-visible:outline-offset-0"
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            aria-label={`${monthLabel(d.month)}: ${d.total} solicitudes`}
          >
            <span className={`w-full max-w-12 rounded-t-[4px] transition-colors ${hover === i ? 'bg-lacre' : 'bg-ink'}`} style={{ height: `${(d.total / max) * 100}%` }} />
            {hover === i && (
              <span className="absolute -top-2 z-10 -translate-y-full rounded bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow">
                <strong className="block text-sm">{d.total}</strong>
                solicitudes en {monthLabel(d.month)}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-[2px]" aria-hidden="true">
        {data.map((d) => (
          <span key={d.month} className="flex-1 text-center text-xs text-ink-soft">
            {monthLabel(d.month)}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Barras horizontales con etiqueta y valor directo. */
function Bars({ rows, labelKey, valueKey = 'total', tone = 'bg-ink' }) {
  const max = Math.max(1, ...rows.map((r) => r[valueKey]));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r[labelKey]} className="grid grid-cols-[minmax(0,11rem)_1fr_2.5rem] items-center gap-3 text-sm" title={`${r[labelKey]}: ${r[valueKey]}`}>
          <span className="truncate text-ink-soft">{r[labelKey]}</span>
          <span className="h-3 rounded-r-[4px] bg-paper">
            <span className={`block h-full rounded-r-[4px] ${tone}`} style={{ width: `${(r[valueKey] / max) * 100}%` }} />
          </span>
          <span className="text-right font-semibold tabular-nums">{r[valueKey]}</span>
        </li>
      ))}
    </ul>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const today = new Date();
  const [from, setFrom] = useState(iso(new Date(today.getTime() - 180 * 864e5)));
  const [to, setTo] = useState(iso(today));
  const [exporting, setExporting] = useState(false);
  const { data, error, loading } = useFetch(() => api.get(`/reports/summary?from=${from}&to=${to}`), [from, to]);

  return (
    <div className="mx-auto max-w-6xl px-5 pt-12">
      <PageHeader
        title="Reportes de gestión"
        actions={
          <button
            type="button"
            className="btn btn-quiet"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              try {
                await api.download(`/reports/export.csv?from=${from}&to=${to}`, `tramites_${from}_${to}.csv`);
              } finally {
                setExporting(false);
              }
            }}
          >
            {exporting ? <Spinner /> : <Download className="size-4" aria-hidden="true" />} Exportar CSV
          </button>
        }
      >
        {user.role === 'admin' ? 'Cómo se están atendiendo los trámites en toda la universidad.' : 'Indicadores de atención de los trámites.'}
      </PageHeader>

      <div className="mb-8 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="from" className="label">
            Desde
          </label>
          <input id="from" type="date" className="field" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="to" className="label">
            Hasta
          </label>
          <input id="to" type="date" className="field" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </div>
      </div>

      {loading && !data ? (
        <Loading />
      ) : error ? (
        <Alert tone="error">{error.message}</Alert>
      ) : (
        <div className={loading ? 'opacity-60 transition-opacity' : ''}>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-4">
            {[
              ['Solicitudes recibidas', data.totals.received, `${data.totals.in_progress} en curso`],
              ['Atendidas a tiempo', `${data.totals.on_time_pct}%`, `${data.totals.on_time} de ${data.totals.finished_with_deadline} concluidas`],
              ['Tiempo promedio', `${data.totals.avg_days ?? 0}`, 'días hábiles hasta concluir'],
              ['Con observación', `${data.totals.observed_pct}%`, `${data.totals.ever_observed} expedientes observados`],
            ].map(([k, v, sub]) => (
              <div key={k} className="bg-sheet px-5 py-5">
                <dt className="text-sm text-ink-soft">{k}</dt>
                <dd className="mt-1 font-serif text-[2.5rem] leading-none font-semibold">{v}</dd>
                <dd className="mt-2 text-sm text-ink-faint">{sub}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
            <section className="sheet p-6 pl-12">
              <h2 className="text-xl">Solicitudes por mes</h2>
              <div className="mt-6">
                {data.by_month.length ? <Columns data={data.by_month} label="Solicitudes recibidas por mes" /> : <p className="text-ink-soft">Sin datos en este rango.</p>}
              </div>
            </section>
            <section className="sheet p-6">
              <h2 className="text-xl">Trámites más solicitados</h2>
              <div className="mt-5">
                <Bars rows={data.by_procedure} labelKey="name" />
              </div>
            </section>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1.4fr]">
            <section className="sheet p-6">
              <h2 className="text-xl">Estado actual</h2>
              <div className="mt-5">
                <Bars rows={data.by_state} labelKey="label" tone="bg-tinta-azul" />
              </div>
            </section>
            <section className="sheet overflow-x-auto">
              <h2 className="px-6 pt-6 text-xl">Por oficina</h2>
              <table className="table-plain mt-3 w-full min-w-[32rem]">
                <thead>
                  <tr>
                    <th scope="col">Oficina</th>
                    <th scope="col" className="text-right">En bandeja</th>
                    <th scope="col" className="text-right">Vencidos</th>
                    <th scope="col" className="text-right">Atendidos</th>
                    <th scope="col" className="text-right">Días promedio</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_office.map((o) => (
                    <tr key={o.id}>
                      <td className="font-medium" title={o.name}>{o.short_name}</td>
                      <td className="text-right tabular-nums">{o.open}</td>
                      <td className={`text-right tabular-nums ${o.overdue ? 'font-semibold text-lacre' : ''}`}>{o.overdue}</td>
                      <td className="text-right tabular-nums">{o.handled}</td>
                      <td className="text-right tabular-nums">{o.avg_days ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>

          {data.notifications?.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl">Avisos enviados</h2>
              <p className="mt-1 text-sm text-ink-soft">
                {data.notifications.map((n) => `${n.channel === 'email' ? 'Correo' : 'WhatsApp'} ${n.status === 'simulated' ? 'simulado' : n.status === 'sent' ? 'enviado' : 'fallido'}: ${n.total}`).join(' · ')}
              </p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
