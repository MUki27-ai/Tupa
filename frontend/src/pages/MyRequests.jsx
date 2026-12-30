import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PenLine } from 'lucide-react';
import { api } from '../lib/api.js';
import { date } from '../lib/format.js';
import { Alert, DeadlineTag, Empty, Loading, PageHeader, StateBadge, useFetch } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';

const FINAL = ['issued', 'rejected'];

export default function MyRequests() {
  const { user } = useAuth();
  const { data, error, loading } = useFetch(() => api.get('/requests'), []);
  const [tab, setTab] = useState('open');

  if (loading) return <Loading />;
  const open = data?.filter((r) => !FINAL.includes(r.state)) ?? [];
  const closed = data?.filter((r) => FINAL.includes(r.state)) ?? [];
  const observed = open.filter((r) => r.state === 'observed');
  const list = tab === 'open' ? open : closed;

  return (
    <div className="mx-auto max-w-6xl px-5 pt-12">
      <PageHeader
        title={`Hola, ${user.full_name.split(' ')[0]}`}
        actions={
          <Link to="/tramites" className="btn btn-primary">
            Nuevo trámite
          </Link>
        }
      >
        Aquí sigues cada solicitud que presentaste.
      </PageHeader>

      {error && <Alert tone="error">{error.message}</Alert>}

      {observed.length > 0 && (
        <div className="mb-8 space-y-3">
          {observed.map((r) => (
            <Link key={r.id} to={`/mis-tramites/${r.id}`} className="flex gap-4 rounded-md border border-plazo/35 bg-plazo-wash px-5 py-4 hover:border-plazo">
              <PenLine className="mt-0.5 size-5 shrink-0 text-plazo" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Corrige tu {r.procedure_name.toLowerCase()} <span className="code font-medium text-ink-soft">{r.code}</span>
                </p>
                <p className="mt-0.5 text-[0.9375rem]">«{r.observation}»</p>
                <p className="mt-1 text-sm text-ink-soft">El plazo está en pausa hasta que envíes la corrección.</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      <div role="tablist" aria-label="Filtrar trámites" className="mb-4 flex gap-1 border-b border-line">
        {[
          ['open', `En curso (${open.length})`],
          ['closed', `Concluidos (${closed.length})`],
        ].map(([k, label]) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-3 py-2.5 font-medium ${tab === k ? 'border-lacre text-ink' : 'border-transparent text-ink-soft hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty
          title={tab === 'open' ? 'No tienes trámites en curso' : 'Aún no tienes trámites concluidos'}
          action={
            tab === 'open' && (
              <Link to="/tramites" className="btn btn-ink">
                Buscar un trámite
              </Link>
            )
          }
        >
          {tab === 'open' ? 'Elige un trámite del catálogo para empezar.' : 'Cuando un trámite termine, lo verás aquí con su documento.'}
        </Empty>
      ) : (
        <div className="sheet overflow-x-auto">
          <table className="table-plain w-full min-w-[44rem]">
            <thead>
              <tr>
                <th scope="col">Expediente</th>
                <th scope="col">Estado</th>
                <th scope="col">Dónde está</th>
                <th scope="col">Plazo</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link to={`/mis-tramites/${r.id}`} className="font-semibold hover:text-lacre">
                      {r.procedure_name}
                    </Link>
                    <p className="text-sm text-ink-soft">
                      <span className="code">{r.code}</span> · {date(r.created_at)}
                    </p>
                  </td>
                  <td>
                    <StateBadge state={r.state} label={r.state_label} />
                  </td>
                  <td className="text-[0.9375rem]">{r.office_name}</td>
                  <td>
                    <DeadlineTag item={r} />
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
