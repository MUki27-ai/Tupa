import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, FileCheck2, PenLine } from 'lucide-react';
import { api } from '../lib/api.js';
import { ACTION_LABELS, date, dateLong, dateTime, money, plural } from '../lib/format.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Field, Loading, Spinner, StateBadge, Toast, useFetch } from '../components/ui.jsx';
import RouteSeals from '../components/RouteSeals.jsx';
import Requirements, { missingDocuments } from '../components/Requirements.jsx';
import PaymentPanel from '../components/PaymentPanel.jsx';

function Deadline({ d }) {
  if (d.state === 'registered') return <p className="text-ink-soft">Empieza a contar cuando se valide el pago.</p>;
  if (d.finished_at)
    return (
      <p>
        Concluyó el <strong>{date(d.finished_at)}</strong>
        {d.due_date && <span className="block text-sm text-ink-soft">Vencía el {date(d.due_date)}</span>}
      </p>
    );
  const late = d.days_left < 0;
  return (
    <>
      <p className={`font-serif text-4xl font-semibold ${late ? 'text-lacre' : d.deadline === 'warning' ? 'text-plazo' : d.deadline === 'paused' ? 'text-plazo' : 'text-ink'}`}>
        {Math.abs(d.days_left)}
        <span className="ml-2 font-sans text-base font-medium text-ink-soft">{late ? `${Math.abs(d.days_left) === 1 ? 'día hábil' : 'días hábiles'} de retraso` : Math.abs(d.days_left) === 1 ? 'día hábil' : 'días hábiles'}</span>
      </p>
      <p className="mt-1 text-sm text-ink-soft">Vence el {dateLong(d.due_date)}</p>
      {d.deadline === 'paused' && <p className="mt-2 text-sm font-medium text-plazo">En pausa desde el {date(d.paused_since)}: el tiempo de corrección no cuenta.</p>}
      {d.paused_days > 0 && d.deadline !== 'paused' && <p className="mt-2 text-sm text-ink-soft">Se sumaron {plural(d.paused_days, 'día', 'días')} por la corrección.</p>}
    </>
  );
}

function History({ movements }) {
  return (
    <ol className="relative space-y-5 border-l border-line-strong pl-6">
      {[...movements].reverse().map((m) => (
        <li key={m.id} className="relative">
          <span
            className={`absolute top-1.5 -left-[1.86rem] size-3 rounded-full border-2 border-sheet ${
              m.action === 'observe' ? 'bg-plazo' : m.action === 'reject' ? 'bg-lacre' : ['approve', 'issue'].includes(m.action) ? 'bg-visto' : 'bg-ink-soft'
            }`}
            aria-hidden="true"
          />
          <p className="font-semibold">
            {ACTION_LABELS[m.action]}
            {m.action === 'derive' && m.to_office && <span className="font-normal"> a {m.to_office}</span>}
          </p>
          <p className="text-sm text-ink-soft">
            {dateTime(m.created_at)} · {m.actor_name ?? 'Sistema'}
            {m.action !== 'derive' && m.to_office && m.action !== 'register' ? ` · ${m.to_office}` : ''}
          </p>
          {m.comment && <p className="mt-1 rounded bg-paper px-3 py-2 text-[0.9375rem]">{m.comment}</p>}
        </li>
      ))}
    </ol>
  );
}

const STAFF_ACTIONS = {
  receive: { label: 'Recibir expediente', tone: 'btn-ink', help: 'Confirma que el expediente llegó a tu oficina.' },
  derive: { label: 'Derivar', tone: 'btn-ink', help: 'Envía el expediente a la siguiente oficina de su ruta.' },
  approve: { label: 'Aprobar', tone: 'btn-primary', help: 'Da la conformidad final al trámite.' },
  issue: { label: 'Emitir documento', tone: 'btn-primary', help: 'Genera el documento final con código QR y sello de integridad.' },
  observe: { label: 'Observar', tone: 'btn-quiet', help: 'Pide al estudiante que corrija algo. El plazo se pausa.', comment: true },
  reject: { label: 'Denegar', tone: 'btn-quiet', help: 'Termina el trámite sin aprobarlo. Explica el motivo.', comment: true },
};

function StaffPanel({ d, user, onDone }) {
  const [action, setAction] = useState(null);
  const [comment, setComment] = useState('');
  const [toOffice, setToOffice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const templates = useFetch(() => api.get('/office/templates'), []);
  const offices = useFetch(() => (user.role === 'admin' ? api.get('/office/offices') : Promise.resolve([])), [user.role]);

  const mine = user.role === 'admin' || user.office_id === d.current_office_id;
  const actions = d.available_actions.filter((a) => STAFF_ACTIONS[a]);
  const nextOffice = d.route.find((r) => r.office_id === d.next_office_id);

  if (!mine)
    return <p className="text-sm text-ink-soft">El expediente está en {d.office_name}. Solo esa oficina puede registrar acciones.</p>;
  if (!actions.length) return <p className="text-sm text-ink-soft">{d.state === 'observed' ? 'Esperando la corrección del estudiante.' : 'No hay acciones pendientes para este expediente.'}</p>;

  async function run(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { action, comment: comment.trim() || undefined };
      if (action === 'derive' && toOffice) body.to_office_id = Number(toOffice);
      const nd = await api.post(`/office/requests/${d.id}/action`, body);
      setAction(null);
      setComment('');
      onDone(nd, action);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const primary = actions.filter((a) => !STAFF_ACTIONS[a].comment);
  const secondary = actions.filter((a) => STAFF_ACTIONS[a].comment);
  const approveBlocked = d.next_office_id && user.role !== 'admin';

  return (
    <div>
      {!action ? (
        <div className="space-y-2">
          {primary.map((a) => (
            <button
              key={a}
              type="button"
              className={`btn ${STAFF_ACTIONS[a].tone} w-full`}
              onClick={() => setAction(a)}
              disabled={a === 'approve' && approveBlocked}
              title={a === 'approve' && approveBlocked ? 'Primero deriva a la siguiente oficina de la ruta' : undefined}
            >
              {a === 'derive' && nextOffice ? `Derivar a ${nextOffice.short_name ?? nextOffice.name}` : STAFF_ACTIONS[a].label}
            </button>
          ))}
          {approveBlocked && primary.includes('approve') && <p className="hint">Este expediente aún debe pasar por {nextOffice?.name}.</p>}
          <div className="grid grid-cols-2 gap-2 pt-1">
            {secondary.map((a) => (
              <button key={a} type="button" className={`btn ${STAFF_ACTIONS[a].tone}`} onClick={() => setAction(a)}>
                {STAFF_ACTIONS[a].label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <form onSubmit={run} className="space-y-4">
          <div>
            <p className="font-semibold">{STAFF_ACTIONS[action].label}</p>
            <p className="text-sm text-ink-soft">{STAFF_ACTIONS[action].help}</p>
          </div>
          {action === 'derive' && user.role === 'admin' && (
            <Field label="Oficina de destino" id="to-office" hint="Por defecto, la siguiente de la ruta.">
              <select id="to-office" className="field" value={toOffice} onChange={(e) => setToOffice(e.target.value)}>
                <option value="">{nextOffice ? nextOffice.name : 'Elige una oficina'}</option>
                {offices.data?.filter((o) => o.id !== d.current_office_id).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {action === 'observe' && templates.data && (
            <div>
              <p className="label">Observaciones frecuentes</p>
              <div className="flex flex-col gap-1.5">
                {templates.data.map((t) => (
                  <button key={t} type="button" onClick={() => setComment(t)} className="rounded border border-line px-3 py-2 text-left text-sm hover:border-ink">
                    {t}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field label={STAFF_ACTIONS[action].comment ? 'Motivo (lo verá el estudiante)' : 'Comentario (opcional)'} id="comment">
            <textarea id="comment" rows={3} className="field" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} required={STAFF_ACTIONS[action].comment} />
          </Field>
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex gap-2">
            <button className={`btn ${action === 'reject' ? 'btn-primary' : STAFF_ACTIONS[action].tone === 'btn-quiet' ? 'btn-ink' : STAFF_ACTIONS[action].tone} flex-1`} disabled={busy || (STAFF_ACTIONS[action].comment && comment.trim().length < 5)}>
              {busy && <Spinner />} Confirmar
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setAction(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function Resubmit({ d, onDone }) {
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onDone(await api.post(`/requests/${d.id}/resubmit`, { comment: comment.trim() || undefined }), 'resubmit');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send} className="mt-5 space-y-3">
      <Field label="Mensaje para la oficina (opcional)" id="resubmit-comment">
        <textarea id="resubmit-comment" rows={2} className="field" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Por ejemplo: adjunté la foto con fondo blanco." />
      </Field>
      {error && <Alert tone="error">{error}</Alert>}
      <button className="btn btn-primary" disabled={busy || missingDocuments(d).length > 0}>
        {busy && <Spinner />} Enviar corrección
      </button>
    </form>
  );
}

const TOASTS = {
  receive: 'Expediente recibido',
  derive: 'Expediente derivado',
  approve: 'Trámite aprobado',
  issue: 'Documento emitido',
  observe: 'Observación enviada al estudiante',
  reject: 'Trámite denegado',
  resubmit: 'Corrección enviada',
  pay: 'Pago validado',
};

export default function RequestDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data: d, error, loading, setData, reload } = useFetch(() => api.get(`/requests/${id}`), [id]);
  const [toast, setToast] = useState(null);
  const [animate, setAnimate] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const isStudent = user.role === 'student';

  if (loading && !d) return <Loading />;
  if (error)
    return (
      <div className="mx-auto max-w-3xl px-5 pt-12">
        <Alert tone="error">{error.message}</Alert>
      </div>
    );

  const done = (nd, action) => {
    setData(nd);
    setToast(TOASTS[action]);
    setAnimate(action === 'issue' ? 'doc' : `o${nd.current_office_id}`);
  };
  const back = isStudent ? ['/mis-tramites', 'Mis trámites'] : ['/oficina', 'Bandeja'];

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10">
      <Link to={back[0]} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft className="size-4" /> {back[1]}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="code text-ink-soft">{d.code}</p>
          <h1 className="text-[2.25rem] leading-tight">{d.procedure_name}</h1>
          {!isStudent && (
            <p className="mt-1 text-ink-soft">
              {d.applicant_name} · código {d.applicant_code} · {d.applicant_school}
            </p>
          )}
        </div>
        <StateBadge state={d.state} label={d.state_label} />
      </div>

      <section className="sheet mt-6 px-6 py-8 sm:px-10" aria-labelledby="ruta-title">
        <h2 id="ruta-title" className="sr-only">
          Ruta del expediente
        </h2>
        <RouteSeals detail={d} animateKey={animate} />
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-8">
          {isStudent && d.state === 'observed' && (
            <section className="rounded-lg border border-plazo/40 bg-plazo-wash p-6">
              <div className="flex gap-3">
                <PenLine className="mt-1 size-5 shrink-0 text-plazo" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <h2 className="text-2xl">{d.office_name} observó tu expediente</h2>
                  <p className="mt-2 text-[1.0625rem]">«{d.observation}»</p>
                  <p className="mt-2 text-sm text-ink-soft">Corrige o reemplaza el documento y envía la corrección. El plazo está en pausa mientras tanto.</p>
                  <div className="mt-3 rounded-md bg-sheet px-4">
                    <Requirements detail={d} canUpload onUploaded={reload} showPayment={false} />
                  </div>
                  <Resubmit d={d} onDone={done} />
                </div>
              </div>
            </section>
          )}

          {isStudent && d.state === 'registered' && (
            <section className="sheet p-6">
              <h2 className="text-2xl">Falta completar tu solicitud</h2>
              {missingDocuments(d).length > 0 ? (
                <>
                  <p className="mt-1 text-ink-soft">Adjunta los documentos que faltan y luego valida tu pago.</p>
                  <Requirements detail={d} canUpload onUploaded={reload} showPayment={false} />
                </>
              ) : (
                <>
                  <p className="mb-6 mt-1 text-ink-soft">Valida tu pago para que el expediente pase a revisión.</p>
                  <PaymentPanel detail={d} onPaid={(nd) => done(nd, 'pay')} />
                </>
              )}
            </section>
          )}

          {d.issued && (
            <section className="flex flex-col gap-5 rounded-lg border border-visto/30 bg-visto-wash p-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex gap-3">
                <FileCheck2 className="mt-1 size-6 shrink-0 text-visto" aria-hidden="true" />
                <div>
                  <h2 className="text-2xl text-visto">Documento emitido</h2>
                  <p className="mt-1 text-[0.9375rem]">
                    Código de verificación <span className="code">{d.issued.verification_code}</span>
                  </p>
                  <Link to={`/verificar/${d.issued.verification_code}`} className="btn-link text-sm">
                    Ver la verificación pública
                  </Link>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ink"
                disabled={downloading}
                onClick={async () => {
                  setDownloading(true);
                  try {
                    await api.download(`/requests/${d.id}/certificate`, `${d.code}.pdf`);
                  } catch (err) {
                    setToast(err.message);
                  } finally {
                    setDownloading(false);
                  }
                }}
              >
                {downloading ? <Spinner /> : <Download className="size-4" aria-hidden="true" />} Descargar PDF
              </button>
            </section>
          )}

          {!(isStudent && ['observed', 'registered'].includes(d.state)) && (
            <section>
              <h2 className="text-2xl">Requisitos y documentos</h2>
              <div className="sheet mt-3 px-5">
                <Requirements detail={d} canUpload={false} />
              </div>
            </section>
          )}

          <section>
            <h2 className="text-2xl">Historial</h2>
            <div className="mt-4 pl-1.5">
              <History movements={d.movements} />
            </div>
          </section>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          {!isStudent && (
            <div className="sheet p-5">
              <h2 className="mb-3 font-sans text-sm font-semibold text-ink-soft">Acciones de la oficina</h2>
              <StaffPanel d={d} user={user} onDone={done} />
            </div>
          )}
          <div className="sheet p-5">
            <h2 className="mb-2 font-sans text-sm font-semibold text-ink-soft">Plazo legal</h2>
            <Deadline d={d} />
          </div>
          <div className="sheet p-5 text-[0.9375rem]">
            <dl className="space-y-3">
              <div>
                <dt className="text-sm text-ink-soft">Oficina actual</dt>
                <dd className="font-semibold">{d.office_name}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-soft">Registrado</dt>
                <dd>{dateTime(d.created_at)}</dd>
              </div>
              {d.reason && (
                <div>
                  <dt className="text-sm text-ink-soft">Motivo</dt>
                  <dd>{d.reason}</dd>
                </div>
              )}
              <div>
                <dt className="text-sm text-ink-soft">Pago</dt>
                <dd>
                  {d.payment
                    ? d.payment.status === 'confirmed'
                      ? `${money(d.payment.amount)} · operación ${d.payment.operation_number}`
                      : `${money(d.payment.amount)} pendiente`
                    : 'Trámite gratuito'}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
