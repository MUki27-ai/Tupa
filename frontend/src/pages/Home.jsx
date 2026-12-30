import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.js';
import { money, plural } from '../lib/format.js';
import RouteSeals from '../components/RouteSeals.jsx';
import { useAuth } from '../lib/auth.jsx';

/** Expediente de muestra para enseñar cómo se ve el seguimiento. */
const SAMPLE = {
  state: 'under_review',
  current_office_id: 2,
  paused_since: null,
  route: [
    { office_id: 1, name: 'Unidad de Trámite Documentario', short_name: 'Trámite Documentario' },
    { office_id: 2, name: 'Dirección de Servicios Académicos', short_name: 'Servicios Académicos' },
  ],
  movements: [{ action: 'derive', from_office_id: 1, created_at: new Date(Date.now() - 864e5 * 2).toISOString() }],
};

function useSearch(q) {
  const [results, setResults] = useState(null);
  useEffect(() => {
    if (q.trim().length < 2) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => {
      api
        .get(`/procedures?q=${encodeURIComponent(q)}`)
        .then((d) => setResults(d.results.slice(0, 6)))
        .catch(() => setResults([]));
    }, 180);
    return () => clearTimeout(t);
  }, [q]);
  return results;
}

export default function Home() {
  const [q, setQ] = useState('');
  const results = useSearch(q);
  const [popular, setPopular] = useState([]);
  const [code, setCode] = useState('');
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    api
      .get('/procedures')
      .then((d) => setPopular([...d.results].sort((a, b) => b.times_requested - a.times_requested).slice(0, 6)))
      .catch(() => {});
  }, []);

  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-12 px-5 pt-14 pb-16 lg:grid-cols-[1.15fr_1fr] lg:items-center lg:pt-20 lg:pb-24">
          <div>
            <h1 className="text-[2.6rem] leading-[1.06] sm:text-display">Presenta tu trámite y síguelo oficina por oficina.</h1>
            <p className="mt-5 max-w-xl text-lg text-ink-soft">
              Constancias, certificados, matrícula y grados del TUPA de la UNSAAC. Pagas, adjuntas tus documentos y recibes el documento final con código QR, sin ir a ventanilla.
            </p>

            <form
              className="relative mt-8 max-w-xl"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                navigate(`/tramites?q=${encodeURIComponent(q)}`);
              }}
            >
              <label htmlFor="buscar" className="label">
                ¿Qué trámite necesitas?
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-faint" aria-hidden="true" />
                <input
                  id="buscar"
                  className="field py-3.5! pl-11! text-base!"
                  placeholder="Por ejemplo: constancia de estudios"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  autoComplete="off"
                  aria-describedby="buscar-ayuda"
                />
              </div>
              <p id="buscar-ayuda" className="hint">
                La búsqueda entiende errores de tipeo y palabras sin tilde.
              </p>
              {results && (
                <div className="sheet absolute inset-x-0 top-[5.6rem] z-10 overflow-hidden shadow-lg" aria-live="polite">
                  {results.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-ink-soft">No encontramos un trámite con ese nombre. Prueba con otra palabra o revisa el catálogo.</p>
                  ) : (
                    <ul>
                      {results.map((p) => (
                        <li key={p.id} className="border-b border-line last:border-0">
                          <Link to={`/tramites/${p.code}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-paper">
                            <span className="font-medium">{p.name}</span>
                            <span className="shrink-0 text-sm text-ink-soft">{money(p.cost)}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </form>
          </div>

          <figure className="sheet relative p-6 sm:p-8" aria-labelledby="muestra-cap">
            <div className="flex items-start justify-between gap-4 border-b border-dashed border-line-strong pb-4">
              <div>
                <p className="text-sm text-ink-soft">Expediente</p>
                <p className="code text-lg">EXP-2026-004812</p>
              </div>
              <div className="text-right">
                <p className="text-sm text-ink-soft">Certificado de estudios</p>
                <p className="font-semibold text-tinta-azul">Quedan 4 días hábiles</p>
              </div>
            </div>
            <div className="pt-6">
              <RouteSeals detail={SAMPLE} />
            </div>
            <figcaption id="muestra-cap" className="mt-6 text-sm text-ink-soft">
              Así ves tu expediente: cada oficina pone su sello cuando termina su parte, y el plazo legal se cuenta solo en días hábiles.
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-3xl">Lo que más se pide</h2>
          <Link to="/tramites" className="btn-link">
            Ver el catálogo completo
          </Link>
        </div>
        <div className="sheet mt-6 overflow-x-auto">
          <table className="table-plain w-full">
            <thead>
              <tr>
                <th scope="col">Trámite</th>
                <th scope="col" className="hidden sm:table-cell">Plazo</th>
                <th scope="col" className="text-right">
                  Derecho de trámite
                </th>
              </tr>
            </thead>
            <tbody>
              {popular.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link to={`/tramites/${p.code}`} className="font-semibold hover:text-lacre">
                      {p.name}
                    </Link>
                    <p className="text-sm text-ink-soft">{p.approval_type === 'automatic' ? 'Se emite al confirmar el pago' : p.office_name}<span className="sm:hidden"> · {plural(p.duration_days, 'día hábil', 'días hábiles')}</span></p>
                  </td>
                  <td className="hidden whitespace-nowrap text-ink-soft sm:table-cell">{plural(p.duration_days, 'día hábil', 'días hábiles')}</td>
                  <td className="text-right font-semibold whitespace-nowrap">{money(p.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-20">
        <h2 className="text-3xl">Cómo funciona</h2>
        <ol className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Elige el trámite', 'Revisa requisitos, costo, plazo y por qué oficinas pasa antes de empezar.'],
            ['Paga con tu código', 'La plataforma te da un código de pago. Al pagar, ingresas el número de operación y se valida al instante.'],
            ['Adjunta tus documentos', 'Sube PDF o fotos de hasta 5 MB. Si algo falta, la oficina te lo observa y lo corriges aquí mismo.'],
            ['Recibe tu documento', 'Te avisamos por correo o WhatsApp. El documento trae un código QR para que cualquiera compruebe que es auténtico.'],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-2 border-ink pt-4">
              <p className="font-serif text-4xl text-lacre">{i + 1}</p>
              <h3 className="mt-2 text-xl">{t}</h3>
              <p className="mt-2 text-ink-soft">{d}</p>
            </li>
          ))}
        </ol>
        {!user && (
          <div className="mt-10 flex flex-wrap gap-3">
            <Link to="/registro" className="btn btn-primary">
              Crear mi cuenta de estudiante
            </Link>
            <Link to="/ingresar" className="btn btn-quiet">
              Ya tengo cuenta
            </Link>
          </div>
        )}
      </section>

      <section className="mx-auto mt-20 max-w-6xl px-5">
        <div className="flex flex-col gap-6 rounded-lg bg-ink px-6 py-8 text-white sm:px-10 md:flex-row md:items-center md:justify-between">
          <div className="flex gap-4">
            <ShieldCheck className="mt-1 size-7 shrink-0 text-[#e9b8c1]" aria-hidden="true" />
            <div>
              <h2 className="text-2xl">¿Te presentaron un documento de la universidad?</h2>
              <p className="mt-1 text-white/75">Ingresa el código que aparece junto al QR y comprueba que no fue alterado.</p>
            </div>
          </div>
          <form
            className="flex w-full max-w-md gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) navigate(`/verificar/${code.trim().toUpperCase()}`);
            }}
          >
            <label htmlFor="codigo-home" className="sr-only">
              Código de verificación
            </label>
            <input
              id="codigo-home"
              className="field code border-white/20! bg-white/10! text-white! placeholder:text-white/45"
              placeholder="UNSAAC-XXXX-XXXX-XXXX"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button className="btn btn-primary">Verificar</button>
          </form>
        </div>
      </section>
    </>
  );
}
