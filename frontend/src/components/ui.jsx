import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Info, Loader2, XCircle } from 'lucide-react';
import { deadlineText } from '../lib/format.js';

const STATE_STYLE = {
  registered: 'bg-paper text-ink-soft border-line-strong',
  under_review: 'bg-tinta-azul-wash text-tinta-azul border-tinta-azul/25',
  derived: 'bg-tinta-azul-wash text-tinta-azul border-tinta-azul/25',
  observed: 'bg-plazo-wash text-plazo border-plazo/30',
  approved: 'bg-visto-wash text-visto border-visto/25',
  issued: 'bg-visto-wash text-visto border-visto/25',
  rejected: 'bg-lacre-wash text-lacre border-lacre/25',
};

export function StateBadge({ state, label }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.8125rem] font-semibold ${STATE_STYLE[state] ?? ''}`}>
      {label}
    </span>
  );
}

/** Indicador de plazo (semáforo) con texto, nunca solo color. */
export function DeadlineTag({ item }) {
  const tone =
    item.deadline === 'overdue'
      ? 'text-lacre'
      : item.deadline === 'warning'
        ? 'text-plazo'
        : item.deadline === 'paused'
          ? 'text-plazo'
          : item.deadline === 'done'
            ? 'text-visto'
            : 'text-ink-soft';
  const dot =
    item.deadline === 'overdue' ? 'bg-lacre' : item.deadline === 'warning' ? 'bg-plazo' : item.deadline === 'ok' ? 'bg-visto' : 'bg-line-strong';
  return (
    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${tone}`}>
      <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
      {deadlineText(item)}
    </span>
  );
}

const ALERT = {
  error: ['bg-lacre-wash border-lacre/30 text-lacre-dark', XCircle],
  warning: ['bg-plazo-wash border-plazo/30 text-[#6d4a06]', AlertTriangle],
  success: ['bg-visto-wash border-visto/25 text-visto', CheckCircle2],
  info: ['bg-tinta-azul-wash border-tinta-azul/20 text-tinta-azul', Info],
};

export function Alert({ tone = 'info', title, children, className = '' }) {
  const [cls, Icon] = ALERT[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-md border px-4 py-3 text-sm ${cls} ${className}`}>
      <Icon className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  );
}

export function Loading({ label = 'Cargando…' }) {
  return (
    <div className="flex items-center gap-2 py-16 justify-center text-ink-soft" role="status">
      <Loader2 className="size-5 animate-spin" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Spinner() {
  return <Loader2 className="size-4 animate-spin" aria-hidden="true" />;
}

export function PageHeader({ title, children, actions }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-[2.25rem] leading-tight">{title}</h1>
        {children && <p className="mt-2 text-ink-soft">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="sheet px-6 py-12 text-center">
      <p className="font-serif text-xl">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-md text-ink-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Field({ label, hint, error, id, children }) {
  return (
    <div>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="error-text" id={`${id}-error`}>
          {error}
        </p>
      ) : (
        hint && <p className="hint">{hint}</p>
      )}
    </div>
  );
}

export function PasswordInput({ id, visible, onToggle, className = '', ...props }) {
  return (
    <div className="relative">
      <input id={id} type={visible ? 'text' : 'password'} className={`field pr-11 ${className}`} {...props} />
      <button
        type="button"
        onClick={onToggle}
        className="absolute top-1/2 right-1 -translate-y-1/2 rounded p-2 text-ink-soft hover:text-ink"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="size-4.5" aria-hidden="true" /> : <Eye className="size-4.5" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Interruptor accesible (role=switch). */
export function Toggle({ checked, onChange, label, description, id, disabled }) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <p id={`${id}-label`} className="font-semibold">
          {label}
        </p>
        {description && <p className="mt-0.5 text-sm text-ink-soft">{description}</p>}
      </div>
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-visto' : 'bg-line-strong'} disabled:opacity-50`}
      >
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

/** Carga de datos simple con estado. */
export function useFetch(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1), setData: (data) => setState((s) => ({ ...s, data })) };
}

export function Toast({ message, onDone }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 3800);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div role="status" className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-md bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg">
      {message}
    </div>
  );
}

export function Modal({ open, title, onClose, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-ink/40 p-4 sm:p-10" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="modal-title" className="w-full max-w-2xl rounded-lg bg-sheet shadow-xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="modal-title" className="text-xl">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="rounded p-1 text-ink-soft hover:text-ink" aria-label="Cerrar">
            <XCircle className="size-5" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
