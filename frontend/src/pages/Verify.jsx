import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { api } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import { Alert, Loading, useFetch } from '../components/ui.jsx';

function Result({ code }) {
  const { data, error, loading } = useFetch(() => api.get(`/verify/${encodeURIComponent(code)}`), [code]);
  if (loading) return <Loading label="Verificando…" />;
  if (error) return <Alert tone="error">{error.message}</Alert>;
  if (!data.found)
    return (
      <div className="sheet flex gap-4 p-6">
        <ShieldQuestion className="size-9 shrink-0 text-plazo" aria-hidden="true" />
        <div>
          <h2 className="text-2xl">No encontramos ese código</h2>
          <p className="mt-1 text-ink-soft">Revisa que lo hayas copiado igual que en el documento. Si el código está bien y no aparece, el documento no fue emitido por esta plataforma.</p>
        </div>
      </div>
    );
  const ok = data.valid;
  return (
    <div className={`sheet overflow-hidden border-2 ${ok ? 'border-visto' : 'border-lacre'}`}>
      <div className={`flex gap-4 px-6 py-5 ${ok ? 'bg-visto-wash' : 'bg-lacre-wash'}`}>
        {ok ? <ShieldCheck className="size-9 shrink-0 text-visto" aria-hidden="true" /> : <ShieldAlert className="size-9 shrink-0 text-lacre" aria-hidden="true" />}
        <div>
          <h2 className={`text-2xl ${ok ? 'text-visto' : 'text-lacre'}`}>{ok ? 'Documento auténtico' : 'El documento no coincide'}</h2>
          <p className="mt-1">
            {ok
              ? 'Los datos registrados coinciden con el sello de integridad. Compáralos con el papel que tienes en la mano.'
              : 'Los datos guardados no coinciden con su sello. No aceptes este documento y comunícate con la universidad.'}
          </p>
        </div>
      </div>
      <dl className="grid gap-x-8 gap-y-4 px-6 py-6 sm:grid-cols-2">
        {[
          ['Titular', data.holder_name],
          ['Documento', data.procedure_name],
          ['Expediente', <span className="code">{data.request_code}</span>],
          ['Emitido por', data.office_name],
          ['Fecha de emisión', dateTime(data.issued_at)],
          ['Código', <span className="code">{data.verification_code}</span>],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-sm text-ink-soft">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
        <div className="sm:col-span-2">
          <dt className="text-sm text-ink-soft">Huella SHA-256</dt>
          <dd className="code text-[0.78rem] break-all text-ink-soft">{data.sha256}</dd>
        </div>
      </dl>
    </div>
  );
}

export default function Verify() {
  const { code } = useParams();
  const [value, setValue] = useState(code ?? '');
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-3xl px-5 pt-12">
      <h1 className="text-[2.25rem]">Verificar un documento</h1>
      <p className="mt-2 text-ink-soft">Escanea el QR del documento o escribe el código que aparece junto a él.</p>
      <form
        className="mt-6 flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) navigate(`/verificar/${value.trim().toUpperCase()}`);
        }}
      >
        <label htmlFor="vcode" className="sr-only">
          Código de verificación
        </label>
        <input id="vcode" className="field code text-lg!" placeholder="UNSAAC-XXXX-XXXX-XXXX" value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="btn btn-ink">Verificar</button>
      </form>
      <div className="mt-8">{code && <Result code={code} />}</div>
    </div>
  );
}
