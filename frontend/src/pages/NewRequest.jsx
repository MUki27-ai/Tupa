import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check } from 'lucide-react';
import { api } from '../lib/api.js';
import { money, plural, date } from '../lib/format.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Field, Loading, Spinner, useFetch } from '../components/ui.jsx';
import Requirements, { missingDocuments } from '../components/Requirements.jsx';
import PaymentPanel from '../components/PaymentPanel.jsx';

function Steps({ steps, current }) {
  return (
    <ol className="flex flex-wrap gap-x-6 gap-y-2 border-b border-line pb-5" aria-label="Pasos de la solicitud">
      {steps.map((s, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={s} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
            <span
              className={`grid size-7 place-items-center rounded-full border-2 font-serif text-sm font-semibold ${
                done ? 'border-visto bg-visto text-white' : active ? 'border-lacre text-lacre' : 'border-line-strong text-ink-faint'
              }`}
            >
              {done ? <Check className="size-4" strokeWidth={3} aria-hidden="true" /> : i + 1}
            </span>
            <span className={`text-[0.9375rem] ${active ? 'font-semibold' : done ? 'text-ink' : 'text-ink-faint'}`}>{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function NewRequest() {
  const { code } = useParams();
  const [params, setParams] = useSearchParams();
  const exp = params.get('exp');
  const { user } = useAuth();
  const navigate = useNavigate();
  const proc = useFetch(() => api.get(`/procedures/${code}`), [code]);
  const detail = useFetch(() => (exp ? api.get(`/requests/${exp}`) : Promise.resolve(null)), [exp]);
  const [reason, setReason] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [docsDone, setDocsDone] = useState(false);

  if (proc.loading || detail.loading) return <Loading />;
  if (proc.error) return <div className="mx-auto max-w-3xl px-5 pt-12"><Alert tone="error">{proc.error.message}</Alert></div>;
  if (detail.error) return <div className="mx-auto max-w-3xl px-5 pt-12"><Alert tone="error">{detail.error.message}</Alert></div>;
  const p = proc.data;
  const d = detail.data;
  const hasDocs = p.requirements.some((r) => r.kind === 'document');
  const paid = Number(p.cost) > 0;

  const steps = ['Tus datos', ...(hasDocs ? ['Documentos'] : []), ...(paid ? ['Pago'] : []), 'Listo'];
  let stepName = 'Tus datos';
  if (d) {
    if (d.state !== 'registered') stepName = 'Listo';
    else if (hasDocs && (!docsDone || missingDocuments(d).length)) stepName = 'Documentos';
    else stepName = paid ? 'Pago' : 'Listo';
  }
  const current = steps.indexOf(stepName);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.post('/requests', { procedure_id: p.id, reason: reason.trim() || null });
      setParams({ exp: r.id }, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-5 pt-10">
      <Link to={`/tramites/${p.code}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink">
        <ArrowLeft className="size-4" /> {p.name}
      </Link>
      <h1 className="mt-4 text-[2.25rem] leading-tight">Solicitar {p.name.charAt(0).toLowerCase() + p.name.slice(1)}</h1>
      {d && (
        <p className="mt-1 text-ink-soft">
          Expediente <span className="code text-ink">{d.code}</span>
        </p>
      )}

      <div className="sheet mt-8 p-6 sm:p-8">
        <Steps steps={steps} current={current} />

        {stepName === 'Tus datos' && (
          <form onSubmit={create} className="pt-6">
            <h2 className="text-2xl">Revisa tus datos</h2>
            <p className="mt-1 text-ink-soft">Los tomamos de tu cuenta. Así aparecerán en el documento final.</p>
            <dl className="mt-5 grid gap-x-8 gap-y-4 rounded-md bg-paper/70 p-5 sm:grid-cols-2">
              {[
                ['Nombres y apellidos', user.full_name],
                ['Código de estudiante', user.code],
                ['DNI', user.dni],
                ['Escuela profesional', user.school],
                ['Correo para avisos', user.email],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-sm text-ink-soft">{k}</dt>
                  <dd className="font-semibold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6">
              <Field label="Motivo de la solicitud (opcional)" id="reason" hint="Por ejemplo: postulación a beca, prácticas preprofesionales.">
                <input id="reason" className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              </Field>
            </div>
            <label className="mt-6 flex items-start gap-3">
              <input type="checkbox" className="mt-1 size-4 accent-lacre" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span className="text-[0.9375rem]">Declaro que los datos y documentos que presento son verdaderos.</span>
            </label>
            {error && <Alert tone="error" className="mt-5">{error}</Alert>}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
              <p className="text-sm text-ink-soft">
                {money(p.cost)} · {plural(p.duration_days, 'día hábil', 'días hábiles')} de plazo
              </p>
              <button className="btn btn-primary" disabled={!agree || busy}>
                {busy && <Spinner />} Registrar solicitud
              </button>
            </div>
          </form>
        )}

        {stepName === 'Documentos' && d && (
          <div className="pt-6">
            <h2 className="text-2xl">Adjunta los documentos</h2>
            <p className="mt-1 text-ink-soft">Revisamos que cada archivo sea realmente un PDF, JPG o PNG.</p>
            <div className="mt-3">
              <Requirements detail={d} canUpload onUploaded={detail.reload} showPayment={false} />
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
              <p className="text-sm text-ink-soft">
                {missingDocuments(d).length ? `Falta ${plural(missingDocuments(d).length, 'documento', 'documentos')}.` : 'Tienes todo lo necesario.'}
              </p>
              <button type="button" className="btn btn-primary" disabled={missingDocuments(d).length > 0} onClick={() => setDocsDone(true)}>
                {paid ? 'Continuar al pago' : 'Enviar solicitud'}
              </button>
            </div>
          </div>
        )}

        {stepName === 'Pago' && d && (
          <div className="pt-6">
            <h2 className="text-2xl">Paga el derecho de trámite</h2>
            <p className="mb-6 mt-1 text-ink-soft">El plazo de {plural(p.duration_days, 'día hábil', 'días hábiles')} empieza a contar cuando validamos tu pago.</p>
            <PaymentPanel detail={d} onPaid={(nd) => detail.setData(nd)} />
          </div>
        )}

        {stepName === 'Listo' && d && (
          <div className="pt-8 text-center">
            <div className="stamp stamp-done stamp-animate mx-auto size-24!" style={{ '--tilt': '-8deg' }} aria-hidden="true">
              <Check className="size-9" strokeWidth={2.6} />
            </div>
            <h2 className="mt-6 text-3xl">{d.state === 'issued' ? 'Tu documento ya está listo' : 'Solicitud enviada'}</h2>
            <p className="mx-auto mt-2 max-w-lg text-ink-soft">
              {d.state === 'issued'
                ? 'Se aprobó de forma automática. Puedes descargarlo ahora con su código QR.'
                : `Tu expediente está en ${d.office_name}. El plazo vence el ${date(d.due_date)}. Te avisaremos cada vez que avance.`}
            </p>
            <button type="button" className="btn btn-ink mt-6" onClick={() => navigate(`/mis-tramites/${d.id}`)}>
              Ver mi expediente
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
