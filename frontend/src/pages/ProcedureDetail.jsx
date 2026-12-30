import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, FileText, ScanLine } from 'lucide-react';
import { api } from '../lib/api.js';
import { money, plural } from '../lib/format.js';
import { Alert, Loading, useFetch } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';

const KIND_ICON = { document: FileText, payment: Banknote, auto_check: ScanLine };
const KIND_NOTE = { document: 'Lo adjuntas en PDF, JPG o PNG', payment: 'Pagas con el código que te damos', auto_check: 'Lo revisa el sistema, no adjuntas nada' };

export default function ProcedureDetail() {
  const { code } = useParams();
  const { user } = useAuth();
  const { data: p, error, loading } = useFetch(() => api.get(`/procedures/${code}`), [code]);

  if (loading) return <Loading />;
  if (error)
    return (
      <div className="mx-auto max-w-3xl px-5 pt-12">
        <Alert tone="error">{error.message}</Alert>
      </div>
    );

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10">
      <Link to="/tramites" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft className="size-4" /> Catálogo
      </Link>
      <div className="mt-5 grid gap-10 lg:grid-cols-[1fr_20rem]">
        <article>
          <p className="text-sm text-ink-faint">
            <span className="code">{p.code}</span> · {p.category}
          </p>
          <h1 className="mt-1 text-[2.4rem] leading-tight">{p.name}</h1>
          <p className="mt-3 max-w-2xl text-lg text-ink-soft">{p.description}</p>

          <h2 className="mt-10 text-2xl">Requisitos</h2>
          <ul className="mt-4 space-y-3">
            {p.requirements.map((r) => {
              const Icon = KIND_ICON[r.kind];
              return (
                <li key={r.id} className="flex gap-3.5">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border border-line-strong bg-sheet">
                    <Icon className="size-4 text-ink-soft" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-medium">{r.description}</p>
                    <p className="text-sm text-ink-soft">
                      {KIND_NOTE[r.kind]}
                      {!r.is_required && ' · opcional'}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>

          <h2 className="mt-10 text-2xl">Por dónde pasa tu expediente</h2>
          <ol className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-3">
            {p.route.map((r, i) => (
              <li key={r.step} className="flex items-center gap-2">
                <span className="rounded-full border border-dashed border-line-strong bg-sheet px-3.5 py-1.5 text-[0.9375rem]">
                  <span className="mr-1.5 font-serif font-semibold text-lacre">{i + 1}</span>
                  {r.name}
                </span>
                {i < p.route.length - 1 && <span className="text-ink-faint" aria-hidden="true">···</span>}
              </li>
            ))}
          </ol>
          <p className="mt-6 text-sm text-ink-faint">Base legal: {p.legal_basis}. Versión del TUPA: {p.tupa_version}.</p>
        </article>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="sheet p-6">
            <dl className="space-y-4">
              <div>
                <dt className="text-sm text-ink-soft">Derecho de trámite</dt>
                <dd className="font-serif text-3xl font-semibold">{money(p.cost)}</dd>
              </div>
              <div className="rule pt-4">
                <dt className="text-sm text-ink-soft">Plazo máximo</dt>
                <dd className="font-semibold">{plural(p.duration_days, 'día hábil', 'días hábiles')}</dd>
                <dd className="text-sm text-ink-soft">Empieza a contar cuando se confirma tu pago.</dd>
              </div>
              <div className="rule pt-4">
                <dt className="text-sm text-ink-soft">Tipo de aprobación</dt>
                <dd className="font-semibold">{p.approval_type === 'automatic' ? 'Automática' : 'Con evaluación previa'}</dd>
                <dd className="text-sm text-ink-soft">
                  {p.approval_type === 'automatic' ? 'Recibes el documento apenas se valida el pago.' : 'Cada oficina de la ruta revisa tu expediente.'}
                </dd>
              </div>
            </dl>
            <div className="mt-6">
              {!user ? (
                <>
                  <Link to="/ingresar" state={{ from: `/tramites/${p.code}/solicitar` }} className="btn btn-primary w-full">
                    Ingresa para solicitarlo
                  </Link>
                  <p className="hint text-center">
                    ¿No tienes cuenta? <Link to="/registro" className="btn-link">Créala aquí</Link>
                  </p>
                </>
              ) : user.role === 'student' ? (
                <Link to={`/tramites/${p.code}/solicitar`} className="btn btn-primary w-full">
                  Solicitar este trámite
                </Link>
              ) : (
                <p className="text-sm text-ink-soft">Las solicitudes las presentan los estudiantes desde su cuenta.</p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
