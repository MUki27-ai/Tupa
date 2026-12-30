import { useRef, useState } from 'react';
import { CheckCircle2, FileText, Paperclip, ScanLine, Upload } from 'lucide-react';
import { api } from '../lib/api.js';
import { size } from '../lib/format.js';
import { Spinner } from './ui.jsx';

const ACCEPT = 'application/pdf,image/jpeg,image/png';
const MAX = 5 * 1024 * 1024;

/** Fila de un requisito documental con carga de archivo. */
function DocumentRow({ requestId, requirement, docs, canUpload, onUploaded }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const latest = docs.at(-1);

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) return setError('Solo se aceptan archivos PDF, JPG o PNG.');
    if (file.size > MAX) return setError(`El archivo pesa ${size(file.size)}. El máximo es 5 MB.`);
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('requirement_id', requirement.id);
    form.append('file', file);
    try {
      await api.upload(`/requests/${requestId}/documents`, form);
      onUploaded?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3">
        {latest ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-visto" aria-hidden="true" /> : <FileText className="mt-0.5 size-5 shrink-0 text-ink-faint" aria-hidden="true" />}
        <div>
          <p className="font-medium">{requirement.description}</p>
          {docs.length > 0 ? (
            <ul className="mt-1 space-y-0.5">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center gap-1.5 text-sm text-ink-soft">
                  <Paperclip className="size-3.5" aria-hidden="true" />
                  <button type="button" className="hover:text-lacre hover:underline" onClick={() => api.download(`/requests/${requestId}/documents/${d.id}`, d.file_name, { open: true })}>
                    {d.file_name}
                  </button>
                  <span>· {size(d.file_size)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-soft">{requirement.is_required ? 'Pendiente · PDF, JPG o PNG hasta 5 MB' : 'Opcional'}</p>
          )}
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
      {canUpload && (
        <>
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" onChange={pick} tabIndex={-1} aria-hidden="true" />
          <button type="button" className={`btn ${latest ? 'btn-quiet' : 'btn-ink'} shrink-0`} onClick={() => input.current.click()} disabled={busy}>
            {busy ? <Spinner /> : <Upload className="size-4" aria-hidden="true" />}
            {latest ? 'Reemplazar' : 'Adjuntar archivo'}
          </button>
        </>
      )}
    </li>
  );
}

/** Lista de requisitos del expediente: documentos, pago y verificaciones automáticas. */
export default function Requirements({ detail, canUpload, onUploaded, showPayment = true }) {
  const docsFor = (rid) => detail.documents.filter((d) => d.requirement_id === rid);
  return (
    <ul className="divide-y divide-line">
      {detail.requirements.map((r) => {
        if (r.kind === 'document')
          return <DocumentRow key={r.id} requestId={detail.id} requirement={r} docs={docsFor(r.id)} canUpload={canUpload} onUploaded={onUploaded} />;
        if (r.kind === 'payment' && !showPayment) return null;
        const paid = detail.payment?.status === 'confirmed';
        const ok = r.kind === 'payment' ? paid : true;
        return (
          <li key={r.id} className="flex gap-3 py-4">
            {ok ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-visto" aria-hidden="true" /> : <ScanLine className="mt-0.5 size-5 shrink-0 text-ink-faint" aria-hidden="true" />}
            <div>
              <p className="font-medium">{r.description}</p>
              <p className="text-sm text-ink-soft">
                {r.kind === 'payment' ? (paid ? `Pago validado · operación ${detail.payment.operation_number}` : 'Pendiente de pago') : 'Verificado por el sistema'}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function missingDocuments(detail) {
  return detail.requirements.filter((r) => r.kind === 'document' && r.is_required && !detail.documents.some((d) => d.requirement_id === r.id));
}
