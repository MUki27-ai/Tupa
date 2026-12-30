import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { api } from '../lib/api.js';
import { money, plural } from '../lib/format.js';
import { Empty, Loading, PageHeader, useFetch, Alert } from '../components/ui.jsx';

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const category = params.get('categoria') ?? '';
  const cats = useFetch(() => api.get('/procedures/categories'), []);
  const [debounced, setDebounced] = useState(q);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 200);
    return () => clearTimeout(t);
  }, [q]);

  const list = useFetch(() => {
    const s = new URLSearchParams();
    if (debounced.trim()) s.set('q', debounced.trim());
    if (category) s.set('category', category);
    return api.get(`/procedures?${s}`);
  }, [debounced, category]);

  const setCategory = (c) => {
    const s = new URLSearchParams(params);
    if (c) s.set('categoria', c);
    else s.delete('categoria');
    setParams(s, { replace: true });
  };

  return (
    <div className="mx-auto max-w-6xl px-5 pt-12">
      <PageHeader title="Catálogo de trámites">Procedimientos del Texto Único de Procedimientos Administrativos que puedes presentar en línea.</PageHeader>

      <div className="grid gap-8 lg:grid-cols-[14rem_1fr]">
        <aside>
          <div className="relative">
            <label htmlFor="q" className="label">
              Buscar
            </label>
            <Search className="pointer-events-none absolute bottom-3 left-3 size-4 text-ink-faint" aria-hidden="true" />
            <input id="q" className="field pl-9!" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre del trámite" />
          </div>
          <p className="label mt-6">Categoría</p>
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-0.5">
            <li>
              <button type="button" onClick={() => setCategory('')} className={`w-full rounded px-2.5 py-1.5 text-left text-[0.9375rem] ${!category ? 'bg-ink text-white' : 'hover:bg-sheet'}`}>
                Todas
              </button>
            </li>
            {cats.data?.map((c) => (
              <li key={c.category}>
                <button
                  type="button"
                  onClick={() => setCategory(c.category)}
                  aria-pressed={category === c.category}
                  className={`flex w-full justify-between gap-3 rounded px-2.5 py-1.5 text-left text-[0.9375rem] ${category === c.category ? 'bg-ink text-white' : 'hover:bg-sheet'}`}
                >
                  {c.category} <span className="opacity-60">{c.total}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section aria-live="polite">
          {list.loading && !list.data ? (
            <Loading />
          ) : list.error ? (
            <Alert tone="error">{list.error.message}</Alert>
          ) : list.data.results.length === 0 ? (
            <Empty title="No encontramos ese trámite">Prueba con otra palabra, por ejemplo «constancia», «matrícula» o «bachiller».</Empty>
          ) : (
            <>
              <p className="mb-3 text-sm text-ink-soft">{plural(list.data.total, 'trámite', 'trámites')}</p>
              <ul className="sheet divide-y divide-line">
                {list.data.results.map((p) => (
                  <li key={p.id}>
                    <Link to={`/tramites/${p.code}`} className="grid gap-x-6 gap-y-1 px-5 py-4 hover:bg-paper/60 sm:grid-cols-[1fr_auto]">
                      <div>
                        <p className="text-sm text-ink-faint">
                          <span className="code">{p.code}</span> · {p.category}
                        </p>
                        <p className="mt-0.5 text-lg font-semibold">{p.name}</p>
                        <p className="mt-1 text-ink-soft">{p.description}</p>
                      </div>
                      <div className="flex gap-6 sm:flex-col sm:items-end sm:gap-1 sm:text-right">
                        <p className="font-semibold">{money(p.cost)}</p>
                        <p className="text-sm text-ink-soft">{plural(p.duration_days, 'día hábil', 'días hábiles')}</p>
                        {p.approval_type === 'automatic' && <p className="text-sm font-medium text-visto">Emisión inmediata</p>}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
