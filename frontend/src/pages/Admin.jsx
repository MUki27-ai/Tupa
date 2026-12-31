import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';
import { date, money, KIND_LABELS } from '../lib/format.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Field, Loading, Modal, PageHeader, PasswordInput, Spinner, Toast, useFetch } from '../components/ui.jsx';

const TABS = [
  ['procedures', 'Procedimientos TUPA'],
  ['offices', 'Oficinas'],
  ['users', 'Usuarios'],
  ['holidays', 'Feriados'],
];
const CATEGORIES = ['Constancias', 'Certificados', 'Matrícula', 'Grados y títulos', 'Posgrado', 'Servicios'];

function useSave(onSaved) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});
  async function run(fn) {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await fn();
      onSaved(r);
    } catch (err) {
      setError(err.message);
      setFields(err.fields ?? {});
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, run };
}

function Status({ active }) {
  return <span className={`text-sm font-medium ${active ? 'text-visto' : 'text-ink-faint'}`}>{active ? 'Activo' : 'Inactivo'}</span>;
}

/* ---------------- Procedimientos ---------------- */
const emptyProc = { code: '', name: '', description: '', category: 'Constancias', cost: 0, duration_days: 5, approval_type: 'prior_evaluation', legal_basis: 'TUPA de la UNSAAC', tupa_version: '2025', is_active: true, requirements: [], route: [] };

function ProcedureForm({ initial, offices, onSaved, onClose }) {
  const [f, setF] = useState(() => ({ ...emptyProc, ...initial, requirements: initial?.requirements ?? [], route: initial?.route ?? [] }));
  const s = useSave(onSaved);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setReq = (i, patch) => setF((x) => ({ ...x, requirements: x.requirements.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const moveRoute = (i, dir) =>
    setF((x) => {
      const r = [...x.route];
      [r[i], r[i + dir]] = [r[i + dir], r[i]];
      return { ...x, route: r };
    });
  const officeName = (id) => offices.find((o) => o.id === id)?.name ?? `Oficina ${id}`;
  const available = offices.filter((o) => o.is_active && !f.route.includes(o.id));

  function submit(e) {
    e.preventDefault();
    const body = { ...f, cost: Number(f.cost), duration_days: Number(f.duration_days) };
    delete body.id;
    delete body.created_at;
    delete body.updated_at;
    delete body.requests_count;
    s.run(() => (initial?.id ? api.put(`/admin/procedures/${initial.id}`, body) : api.post('/admin/procedures', body)));
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {s.error && <Alert tone="error">{s.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
        <Field label="Código" id="p-code" error={s.fields.code}>
          <input id="p-code" className="field code" value={f.code} onChange={set('code')} placeholder="TUPA-015" required />
        </Field>
        <Field label="Nombre" id="p-name" error={s.fields.name}>
          <input id="p-name" className="field" value={f.name} onChange={set('name')} required />
        </Field>
      </div>
      <Field label="Descripción para el estudiante" id="p-desc">
        <textarea id="p-desc" rows={2} className="field" value={f.description ?? ''} onChange={set('description')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Categoría" id="p-cat">
          <select id="p-cat" className="field" value={f.category} onChange={set('category')}>
            {[...new Set([...CATEGORIES, f.category])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Costo (S/)" id="p-cost" hint="0 si es gratuito" error={s.fields.cost}>
          <input id="p-cost" type="number" min="0" step="0.5" className="field" value={f.cost} onChange={set('cost')} />
        </Field>
        <Field label="Plazo (días hábiles)" id="p-days" error={s.fields.duration_days}>
          <input id="p-days" type="number" min="1" max="365" className="field" value={f.duration_days} onChange={set('duration_days')} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Aprobación" id="p-appr" hint="Automática: se emite al validar el pago, si no pide documentos.">
          <select id="p-appr" className="field" value={f.approval_type} onChange={set('approval_type')}>
            <option value="prior_evaluation">Con evaluación previa</option>
            <option value="automatic">Automática</option>
          </select>
        </Field>
        <Field label="Base legal" id="p-legal">
          <input id="p-legal" className="field" value={f.legal_basis ?? ''} onChange={set('legal_basis')} />
        </Field>
      </div>

      <fieldset>
        <legend className="label">Requisitos</legend>
        <ul className="space-y-2">
          {f.requirements.map((r, i) => (
            <li key={r.id ?? `n${i}`} className="grid gap-2 rounded-md border border-line p-3 sm:grid-cols-[1fr_11rem_auto]">
              <label className="sr-only" htmlFor={`rq-${i}`}>Descripción del requisito {i + 1}</label>
              <input id={`rq-${i}`} className="field" value={r.description} onChange={(e) => setReq(i, { description: e.target.value })} placeholder="Descripción del requisito" />
              <label className="sr-only" htmlFor={`rk-${i}`}>Tipo del requisito {i + 1}</label>
              <select id={`rk-${i}`} className="field" value={r.kind} onChange={(e) => setReq(i, { kind: e.target.value })}>
                {Object.entries(KIND_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>{l}</option>
                ))}
              </select>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" className="accent-lacre" checked={r.is_required} onChange={(e) => setReq(i, { is_required: e.target.checked })} /> Obligatorio
                </label>
                <button type="button" className="rounded p-1.5 text-ink-soft hover:text-lacre" onClick={() => setF((x) => ({ ...x, requirements: x.requirements.filter((_, j) => j !== i) }))} aria-label={`Quitar requisito ${i + 1}`}>
                  <Trash2 className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
        <button type="button" className="btn btn-quiet mt-2" onClick={() => setF((x) => ({ ...x, requirements: [...x.requirements, { description: '', kind: 'document', is_required: true }] }))}>
          <Plus className="size-4" aria-hidden="true" /> Agregar requisito
        </button>
      </fieldset>

      <fieldset>
        <legend className="label">Ruta de oficinas</legend>
        <p className="hint mb-2 mt-0!">El expediente pasa por estas oficinas en orden. No se puede repetir una oficina.</p>
        <ol className="space-y-1.5">
          {f.route.map((id, i) => (
            <li key={id} className="flex items-center gap-3 rounded-md border border-line px-3 py-2">
              <span className="font-serif font-semibold text-lacre">{i + 1}</span>
              <span className="flex-1">{officeName(id)}</span>
              <button type="button" className="rounded p-1 text-ink-soft hover:text-ink disabled:opacity-30" disabled={i === 0} onClick={() => moveRoute(i, -1)} aria-label="Subir">
                <ArrowUp className="size-4" />
              </button>
              <button type="button" className="rounded p-1 text-ink-soft hover:text-ink disabled:opacity-30" disabled={i === f.route.length - 1} onClick={() => moveRoute(i, 1)} aria-label="Bajar">
                <ArrowDown className="size-4" />
              </button>
              <button type="button" className="rounded p-1 text-ink-soft hover:text-lacre" onClick={() => setF((x) => ({ ...x, route: x.route.filter((o) => o !== id) }))} aria-label={`Quitar ${officeName(id)}`}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ol>
        {available.length > 0 && (
          <div className="mt-2">
            <label htmlFor="add-office" className="sr-only">Agregar oficina a la ruta</label>
            <select id="add-office" className="field" value="" onChange={(e) => e.target.value && setF((x) => ({ ...x, route: [...x.route, Number(e.target.value)] }))}>
              <option value="">Agregar oficina a la ruta…</option>
              {available.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </select>
          </div>
        )}
        {s.fields.route && <p className="error-text">{s.fields.route}</p>}
      </fieldset>

      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-lacre" checked={f.is_active} onChange={set('is_active')} /> Visible en el catálogo
      </label>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" disabled={s.busy}>{s.busy && <Spinner />} Guardar procedimiento</button>
      </div>
    </form>
  );
}

function Procedures({ notify }) {
  const list = useFetch(() => api.get('/admin/procedures'), []);
  const offices = useFetch(() => api.get('/admin/offices'), []);
  const [editing, setEditing] = useState(null);
  if (list.loading || offices.loading) return <Loading />;
  if (list.error) return <Alert tone="error">{list.error.message}</Alert>;
  return (
    <>
      <div className="mb-4 flex justify-end">
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
          <Plus className="size-4" aria-hidden="true" /> Nuevo procedimiento
        </button>
      </div>
      <div className="sheet overflow-x-auto">
        <table className="table-plain w-full min-w-[48rem]">
          <thead>
            <tr>
              <th scope="col">Procedimiento</th>
              <th scope="col">Costo</th>
              <th scope="col">Plazo</th>
              <th scope="col">Ruta</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((p) => (
              <tr key={p.id}>
                <td>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-ink-soft"><span className="code">{p.code}</span> · {p.category} · {p.requests_count} solicitudes</p>
                </td>
                <td className="whitespace-nowrap">{money(p.cost)}</td>
                <td className="whitespace-nowrap">{p.duration_days} d.h.</td>
                <td className="text-sm text-ink-soft">{p.route.map((id) => offices.data.find((o) => o.id === id)?.short_name).join(' · ')}</td>
                <td><Status active={p.is_active} /></td>
                <td className="text-right">
                  <button type="button" className="btn-link text-sm" onClick={() => setEditing(p)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={Boolean(editing)} title={editing?.id ? `Editar ${editing.code}` : 'Nuevo procedimiento'} onClose={() => setEditing(null)}>
        {editing && (
          <ProcedureForm
            initial={editing.id ? editing : null}
            offices={offices.data}
            onClose={() => setEditing(null)}
            onSaved={() => {
              setEditing(null);
              list.reload();
              notify('Procedimiento guardado');
            }}
          />
        )}
      </Modal>
    </>
  );
}

/* ---------------- Oficinas ---------------- */
function OfficeForm({ initial, onSaved, onClose }) {
  const [f, setF] = useState({ name: '', short_name: '', email: '', is_active: true, ...initial });
  const s = useSave(onSaved);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body = { name: f.name, short_name: f.short_name, email: f.email, is_active: f.is_active };
        s.run(() => (initial?.id ? api.put(`/admin/offices/${initial.id}`, body) : api.post('/admin/offices', body)));
      }}
    >
      {s.error && <Alert tone="error">{s.error}</Alert>}
      <Field label="Nombre completo" id="o-name" error={s.fields.name}>
        <input id="o-name" className="field" value={f.name} onChange={set('name')} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre corto" id="o-short" hint="Se usa en los sellos" error={s.fields.short_name}>
          <input id="o-short" className="field" value={f.short_name} onChange={set('short_name')} required />
        </Field>
        <Field label="Correo de la oficina" id="o-email" error={s.fields.email}>
          <input id="o-email" type="email" className="field" value={f.email ?? ''} onChange={set('email')} />
        </Field>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-lacre" checked={f.is_active} onChange={set('is_active')} /> Oficina activa
      </label>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" disabled={s.busy}>{s.busy && <Spinner />} Guardar oficina</button>
      </div>
    </form>
  );
}

function Offices({ notify }) {
  const list = useFetch(() => api.get('/admin/offices'), []);
  const [editing, setEditing] = useState(null);
  if (list.loading) return <Loading />;
  return (
    <>
      <div className="mb-4 flex justify-end">
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
          <Plus className="size-4" aria-hidden="true" /> Nueva oficina
        </button>
      </div>
      <div className="sheet overflow-x-auto">
        <table className="table-plain w-full min-w-[40rem]">
          <thead>
            <tr>
              <th scope="col">Oficina</th>
              <th scope="col">Correo</th>
              <th scope="col" className="text-right">Personal</th>
              <th scope="col" className="text-right">En bandeja</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {list.data.map((o) => (
              <tr key={o.id}>
                <td>
                  <p className="font-semibold">{o.name}</p>
                  <p className="text-sm text-ink-soft">{o.short_name}</p>
                </td>
                <td className="text-sm">{o.email}</td>
                <td className="text-right tabular-nums">{o.staff_count}</td>
                <td className="text-right tabular-nums">{o.open_requests}</td>
                <td><Status active={o.is_active} /></td>
                <td className="text-right"><button type="button" className="btn-link text-sm" onClick={() => setEditing(o)}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={Boolean(editing)} title={editing?.id ? 'Editar oficina' : 'Nueva oficina'} onClose={() => setEditing(null)}>
        {editing && <OfficeForm initial={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); notify('Oficina guardada'); }} />}
      </Modal>
    </>
  );
}

/* ---------------- Usuarios ---------------- */
const ROLE = { student: 'Estudiante', office: 'Oficina', admin: 'Administración' };

function UserForm({ initial, offices, onSaved, onClose }) {
  const [f, setF] = useState({ full_name: '', email: '', role: 'office', office_id: '', code: '', dni: '', school: '', is_active: true, password: '', ...initial, ...(initial ? { password: '' } : {}) });
  const [showPassword, setShowPassword] = useState(false);
  const s = useSave(onSaved);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body = {
          full_name: f.full_name, email: f.email, role: f.role, is_active: f.is_active,
          office_id: f.role === 'office' && f.office_id ? Number(f.office_id) : null,
          code: f.role === 'student' ? f.code || null : null,
          dni: f.dni || null, school: f.role === 'student' ? f.school || null : null,
          ...(f.password ? { password: f.password } : {}),
        };
        s.run(() => (initial?.id ? api.put(`/admin/users/${initial.id}`, body) : api.post('/admin/users', body)));
      }}
    >
      {s.error && <Alert tone="error">{s.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombres y apellidos" id="u-name" error={s.fields.full_name}>
          <input id="u-name" className="field" value={f.full_name} onChange={set('full_name')} required />
        </Field>
        <Field label="Correo" id="u-email" error={s.fields.email}>
          <input id="u-email" type="email" className="field" value={f.email} onChange={set('email')} required />
        </Field>
        <Field label="Rol" id="u-role">
          <select id="u-role" className="field" value={f.role} onChange={set('role')}>
            {Object.entries(ROLE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        {f.role === 'office' && (
          <Field label="Oficina" id="u-office" error={s.fields.office_id}>
            <select id="u-office" className="field" value={f.office_id ?? ''} onChange={set('office_id')} required>
              <option value="">Elige la oficina</option>
              {offices.filter((o) => o.is_active).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </Field>
        )}
        {f.role === 'student' && (
          <>
            <Field label="Código de estudiante" id="u-code" error={s.fields.code}>
              <input id="u-code" className="field code" maxLength={6} value={f.code ?? ''} onChange={set('code')} />
            </Field>
            <Field label="DNI" id="u-dni" error={s.fields.dni}>
              <input id="u-dni" className="field code" maxLength={8} value={f.dni ?? ''} onChange={set('dni')} />
            </Field>
          </>
        )}
        <Field label={initial?.id ? 'Nueva contraseña' : 'Contraseña'} id="u-pass" hint={initial?.id ? 'Déjala vacía para no cambiarla' : '8 caracteres o más'} error={s.fields.password}>
          <PasswordInput
            id="u-pass"
            visible={showPassword}
            onToggle={() => setShowPassword((v) => !v)}
            value={f.password}
            onChange={set('password')}
            required={!initial?.id}
            autoComplete="new-password"
          />
        </Field>
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" className="size-4 accent-lacre" checked={f.is_active} onChange={set('is_active')} /> Cuenta activa
      </label>
      <div className="flex justify-end gap-2 border-t border-line pt-4">
        <button type="button" className="btn btn-quiet" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" disabled={s.busy}>{s.busy && <Spinner />} Guardar usuario</button>
      </div>
    </form>
  );
}

function Users({ notify }) {
  const { user: me } = useAuth();
  const list = useFetch(() => api.get('/admin/users'), []);
  const offices = useFetch(() => api.get('/admin/offices'), []);
  const [editing, setEditing] = useState(null);
  const [role, setRole] = useState('');
  if (list.loading || offices.loading) return <Loading />;
  const rows = list.data.filter((u) => !role || u.role === role);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5" role="group" aria-label="Filtrar por rol">
          {[['', 'Todos'], ...Object.entries(ROLE)].map(([k, l]) => (
            <button key={k} type="button" aria-pressed={role === k} onClick={() => setRole(k)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${role === k ? 'border-ink bg-ink text-white' : 'border-line-strong bg-sheet'}`}>
              {l}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}>
          <Plus className="size-4" aria-hidden="true" /> Nuevo usuario
        </button>
      </div>
      <div className="sheet overflow-x-auto">
        <table className="table-plain w-full min-w-[40rem]">
          <thead>
            <tr>
              <th scope="col">Usuario</th>
              <th scope="col">Rol</th>
              <th scope="col">Oficina o escuela</th>
              <th scope="col">Estado</th>
              <th scope="col"><span className="sr-only">Acciones</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td>
                  <p className="font-semibold">{u.full_name}{u.id === me.id && <span className="ml-2 text-sm font-normal text-ink-soft">(tú)</span>}</p>
                  <p className="text-sm text-ink-soft">{u.email}{u.code && <> · <span className="code">{u.code}</span></>}</p>
                </td>
                <td>{ROLE[u.role]}</td>
                <td className="text-sm text-ink-soft">{u.office_name ?? u.school ?? '—'}</td>
                <td><Status active={u.is_active} /></td>
                <td className="text-right"><button type="button" className="btn-link text-sm" onClick={() => setEditing(u)}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Modal open={Boolean(editing)} title={editing?.id ? 'Editar usuario' : 'Nuevo usuario'} onClose={() => setEditing(null)}>
        {editing && <UserForm initial={editing.id ? editing : null} offices={offices.data} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); notify('Usuario guardado'); }} />}
      </Modal>
    </>
  );
}

/* ---------------- Feriados ---------------- */
function Holidays({ notify }) {
  const list = useFetch(() => api.get('/admin/holidays'), []);
  const [f, setF] = useState({ holiday_date: '', description: '' });
  const s = useSave(() => {
    setF({ holiday_date: '', description: '' });
    list.reload();
    notify('Feriado guardado. Los plazos nuevos ya lo toman en cuenta.');
  });
  const [year, setYear] = useState(String(new Date().getFullYear()));
  if (list.loading) return <Loading />;
  const years = [...new Set(list.data.map((h) => h.holiday_date.slice(0, 4)))];
  const rows = list.data.filter((h) => h.holiday_date.startsWith(year));
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div>
        <div className="mb-3 flex gap-1.5" role="group" aria-label="Año">
          {years.map((y) => (
            <button key={y} type="button" aria-pressed={year === y} onClick={() => setYear(y)} className={`rounded-full border px-3.5 py-1.5 text-sm font-medium ${year === y ? 'border-ink bg-ink text-white' : 'border-line-strong bg-sheet'}`}>{y}</button>
          ))}
        </div>
        <ul className="sheet divide-y divide-line">
          {rows.map((h) => (
            <li key={h.holiday_date} className="flex items-center justify-between gap-4 px-5 py-3">
              <div>
                <p className="font-medium">{h.description}</p>
                <p className="text-sm capitalize text-ink-soft">{new Date(`${h.holiday_date}T12:00:00`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              </div>
              <button
                type="button"
                className="rounded p-1.5 text-ink-soft hover:text-lacre"
                aria-label={`Quitar ${h.description} del ${date(h.holiday_date)}`}
                onClick={async () => {
                  await api.del(`/admin/holidays/${h.holiday_date}`);
                  list.reload();
                  notify('Feriado quitado');
                }}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      </div>
      <form
        className="sheet h-fit space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          s.run(() => api.post('/admin/holidays', f));
        }}
      >
        <h2 className="text-xl">Agregar feriado</h2>
        <p className="text-sm text-ink-soft">Los días no laborables no cuentan en los plazos. Sirve también para días de suspensión de labores.</p>
        {s.error && <Alert tone="error">{s.error}</Alert>}
        <Field label="Fecha" id="h-date" error={s.fields.holiday_date}>
          <input id="h-date" type="date" className="field" value={f.holiday_date} onChange={(e) => setF((x) => ({ ...x, holiday_date: e.target.value }))} required />
        </Field>
        <Field label="Motivo" id="h-desc" error={s.fields.description}>
          <input id="h-desc" className="field" value={f.description} onChange={(e) => setF((x) => ({ ...x, description: e.target.value }))} required />
        </Field>
        <button className="btn btn-primary w-full" disabled={s.busy}>{s.busy && <Spinner />} Guardar feriado</button>
      </form>
    </div>
  );
}

export default function Admin() {
  const [tab, setTab] = useState('procedures');
  const [toast, setToast] = useState(null);
  const notify = setToast;
  return (
    <div className="mx-auto max-w-6xl px-5 pt-12">
      <PageHeader title="Mantenimiento">Lo que cambies aquí se aplica de inmediato en el catálogo y en los nuevos expedientes.</PageHeader>
      <div role="tablist" aria-label="Módulos de mantenimiento" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 font-medium ${tab === k ? 'border-lacre text-ink' : 'border-transparent text-ink-soft hover:text-ink'}`}>
            {l}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === 'procedures' && <Procedures notify={notify} />}
        {tab === 'offices' && <Offices notify={notify} />}
        {tab === 'users' && <Users notify={notify} />}
        {tab === 'holidays' && <Holidays notify={notify} />}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
