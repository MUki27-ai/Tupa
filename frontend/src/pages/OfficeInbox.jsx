import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../lib/api.js';
import { date } from '../lib/format.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, DeadlineTag, Empty, Loading, PageHeader, StateBadge, useFetch } from '../components/ui.jsx';

const FILTERS = [
  ['all', 'Todos'],
  ['overdue', 'Vencidos'],
  ['warning', 'Por vencer'],
  ['received', 'Por recibir'],
  ['observed', 'Observados'],
];

export default function OfficeInbox() {
  const { user } = useAuth();
  const { data, error, loading } = useFetch(() => api.get('/office/inbox'), []);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const navigate = useNavigate();

  const items = useMemo(() => {
    if (!data) return [];
    const term = q.trim().toLowerCase();
    return data.items.filter((i) => {
      if (filter === 'overdue' && i.deadline !== 'overdue') return false;
      if (filter === 'warning' && i.deadline !== 'warning') return false;
      if (filter === 'received' && i.state !== 'derived') return false;
      if (filter === 'observed' && i.state !== 'observed') return false;
      if (term && !`${i.code} ${i.applicant_name} ${i.applicant_code} ${i.procedure_name}`.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [data, filter, q]);

  if (loading) return <Loading />;
  const c = data?.counts;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-12">
      <PageHeader title="Bandeja de expedientes">
        {user.role === 'admin' ? 'Todas las oficinas.' : user.office_name}. Ordenada por urgencia: primero lo que vence antes.
      </PageHeader>
      {error && <Alert tone="error">{error.message}</Alert>}

      {c && (
        <dl className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-5">
          {[
            ['Pendientes', c.pending, 'text-ink'],
            ['Vencidos', c.overdue, c.overdue ? 'text-lacre' : 'text-ink'],
            ['Por vencer', c.warning, c.warning ? 'text-plazo' : 'text-ink'],
            ['Observados', c.observed, 'text-ink'],
            ['Atendidos hoy', c.handled_today, 'text-visto'],
          ].map(([k, v, tone]) => (
            <div key={k} className="bg-sheet px-5 py-4">
              <dt className="text-sm text-ink-soft">{k}</dt>
              <dd className={`font-serif text-3xl font-semibold ${tone}`}>{v}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar">
          {FILTERS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${filter === k ? 'border-ink bg-ink text-white' : 'border-line-strong bg-sheet hover:border-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
          <label htmlFor="inbox-q" className="sr-only">
            Buscar en la bandeja
          </label>
          <input id="inbox-q" className="field pl-9!" placeholder="Expediente, nombre o código" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      {items.length === 0 ? (
        <Empty title={data?.items.length ? 'Nada con ese filtro' : 'La bandeja está al día'}>
          {data?.items.length ? 'Prueba con otro filtro o borra la búsqueda.' : 'Cuando llegue un expediente a tu oficina, aparecerá aquí.'}
        </Empty>
      ) : (
        <div className="sheet overflow-x-auto">
          <table className="table-plain w-full min-w-[52rem]">
            <thead>
              <tr>
                <th scope="col">Expediente</th>
                <th scope="col">Solicitante</th>
                <th scope="col">Estado</th>
                <th scope="col">Plazo</th>
                <th scope="col">
                  <span className="sr-only">Abrir</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id} className="cursor-pointer" onClick={() => navigate(`/oficina/expedientes/${i.id}`)}>
                  <td>
                    <Link to={`/oficina/expedientes/${i.id}`} className="font-semibold hover:text-lacre" onClick={(e) => e.stopPropagation()}>
                      {i.procedure_name}
                    </Link>
                    <p className="text-sm text-ink-soft">
                      <span className="code">{i.code}</span> · {date(i.created_at)}
                    </p>
                  </td>
                  <td>
                    <p>{i.applicant_name}</p>
                    <p className="code text-sm text-ink-soft">{i.applicant_code}</p>
                  </td>
                  <td>
                    <StateBadge state={i.state} label={i.state === 'derived' ? 'Por recibir' : i.state_label} />
                  </td>
                  <td>
                    <DeadlineTag item={i} />
                    {i.due_date && <p className="text-sm text-ink-faint">Vence {date(i.due_date)}</p>}
                  </td>
                  <td className="text-right">
                    <span className="text-sm font-semibold text-lacre">Atender</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
