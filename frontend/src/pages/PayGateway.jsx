import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Copy, FlaskConical, Landmark } from 'lucide-react';
import { api } from '../lib/api.js';
import { money } from '../lib/format.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Loading, Spinner, useFetch } from '../components/ui.jsx';

/**
 * Pasarela de pago simulada. Representa a la caja o banco que recauda el derecho de trámite.
 * No procesa dinero real: solo registra una operación de prueba en la tabla bank_operations.
 */
export default function PayGateway() {
  const { paymentCode } = useParams();
  const { user, ready } = useAuth();
  const info = useFetch(() => (user ? api.get(`/payments/${paymentCode}`) : Promise.resolve(null)), [paymentCode, user]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  async function pay() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.post('/payments/simulate', { payment_code: paymentCode }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const waitingData = !!user && !info.error && !info.data;

  return (
    <div className="min-h-dvh bg-[#e9ecef] px-4 py-10">
      <div className="mx-auto max-w-md">
        <div className="mb-4 flex items-center gap-2 rounded-md bg-plazo-wash px-3.5 py-2 text-sm font-medium text-[#6d4a06]">
          <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
          Entorno de pruebas: no se cobra dinero real.
        </div>
        <div className="overflow-hidden rounded-lg bg-white shadow-sm ring-1 ring-black/5">
          <div className="flex items-center gap-3 bg-[#22313f] px-6 py-4 text-white">
            <Landmark className="size-6" aria-hidden="true" />
            <div>
              <p className="font-semibold">Recaudación simulada</p>
              <p className="text-xs text-white/70">Pago de derechos de trámite</p>
            </div>
          </div>
          <div className="px-6 py-6">
            {!ready || info.loading || waitingData ? (
              <Loading />
            ) : !user ? (
              <Alert tone="warning" title="Inicia sesión primero">
                Abre esta página desde tu trámite, con tu sesión iniciada. <Link to="/ingresar" className="btn-link">Ingresar</Link>
              </Alert>
            ) : info.error ? (
              <Alert tone="error">{info.error.message}</Alert>
            ) : result ? (
              <div className="text-center">
                <p className="text-sm text-ink-soft">Pago realizado</p>
                <p className="mt-1 font-serif text-3xl font-semibold">{money(result.amount)}</p>
                <div className="mt-6 rounded-md border-2 border-dashed border-visto bg-visto-wash px-4 py-5">
                  <p className="text-sm text-visto">Número de operación</p>
                  <p className="code mt-1 text-3xl tracking-widest">{result.operationNumber}</p>
                  <button
                    type="button"
                    className="btn btn-quiet mt-3"
                    onClick={() => {
                      navigator.clipboard?.writeText(result.operationNumber);
                      setCopied(true);
                    }}
                  >
                    <Copy className="size-4" aria-hidden="true" /> {copied ? 'Copiado' : 'Copiar número'}
                  </button>
                </div>
                <p className="mt-5 text-sm text-ink-soft">Vuelve a la pestaña de tu trámite y pega este número en «Validar pago».</p>
                {result.repeated && <p className="mt-2 text-sm text-plazo">Este código ya se había pagado: te mostramos la misma operación.</p>}
              </div>
            ) : (
              <>
                <dl className="space-y-3 text-[0.9375rem]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-soft">Código de pago</dt>
                    <dd className="code">{info.data.payment_code}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-soft">Concepto</dt>
                    <dd className="text-right font-medium">{info.data.procedure_name}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink-soft">Expediente</dt>
                    <dd className="code">{info.data.request_code}</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-t border-line pt-3">
                    <dt className="font-semibold">Total</dt>
                    <dd className="font-serif text-2xl font-semibold">{money(info.data.amount)}</dd>
                  </div>
                </dl>
                {error && <Alert tone="error" className="mt-5">{error}</Alert>}
                {info.data.status !== 'pending' ? (
                  <Alert tone="info" className="mt-5">Este código ya fue pagado y validado.</Alert>
                ) : (
                  <button type="button" className="btn mt-6 w-full bg-[#22313f] py-3! text-white hover:bg-[#2d4152]" onClick={pay} disabled={busy}>
                    {busy && <Spinner />} Pagar {money(info.data.amount)}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
