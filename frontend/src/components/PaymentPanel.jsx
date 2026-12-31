import { useState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { api } from '../lib/api.js';
import { dateTime, money } from '../lib/format.js';
import { Alert, Field, Spinner } from './ui.jsx';

/** Paso de pago: código de pago, enlace a la pasarela simulada y validación con el número de operación. */
export default function PaymentPanel({ detail, onPaid }) {
  const [op, setOp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);
  const p = detail?.payment;
  if (!p) return <Alert tone="warning">No se encontró la orden de pago. Recarga la página.</Alert>;
  const expired = p.status === 'expired' || (p.expires_at && new Date(p.expires_at) < new Date());

  async function confirm(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const d = await api.post(`/requests/${detail.id}/payment`, { operation_number: op.trim() });
      onPaid?.(d);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function renew() {
    setBusy(true);
    setError(null);
    try {
      const d = await api.post(`/requests/${detail.id}/payment/renew`);
      onPaid?.(d);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div>
        <p className="text-sm text-ink-soft">Tu código de pago</p>
        <div className="mt-1 flex items-center gap-2">
          <p className="code text-2xl">{p.payment_code}</p>
          <button
            type="button"
            className="rounded p-1.5 text-ink-soft hover:text-ink"
            aria-label="Copiar código de pago"
            onClick={() => {
              navigator.clipboard?.writeText(p.payment_code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            <Copy className="size-4" />
          </button>
          {copied && <span className="text-sm text-visto">Copiado</span>}
        </div>
        <p className="mt-3 font-serif text-3xl font-semibold">{money(p.amount)}</p>
        <p className={`mt-1 text-sm ${expired ? 'font-semibold text-lacre' : 'text-ink-soft'}`}>
          {expired ? 'Este código venció.' : `Válido hasta el ${dateTime(p.expires_at)}`}
        </p>
        <p className="mt-4 text-sm text-ink-soft">
          Paga en caja o agente con este código. En este entorno de prueba la caja se reemplaza por una pasarela simulada.
        </p>
        {expired ? (
          <button type="button" className="btn btn-ink mt-4" onClick={renew} disabled={busy}>
            {busy && <Spinner />} Generar un código nuevo
          </button>
        ) : (
          <a
            href={`/pasarela/${p.payment_code}`}
            target="_blank"
            rel="noopener"
            className="btn btn-quiet mt-4"
            onClick={() => setOpened(true)}
          >
            Abrir la pasarela de pago simulada <ExternalLink className="size-4" aria-hidden="true" />
          </a>
        )}
      </div>

      <form onSubmit={confirm} className="rounded-md border border-dashed border-line-strong bg-paper/60 p-5">
        <h3 className="text-xl">Ya pagué</h3>
        <p className="mt-1 text-sm text-ink-soft">Escribe el número de operación del comprobante. No necesitas subir el voucher: lo validamos con la recaudación.</p>
        {!opened && !expired && (
          <p className="mt-3 text-sm font-medium text-plazo">Primero abre la pasarela, paga y copia el número de operación.</p>
        )}
        <div className="mt-4">
          <Field label="Número de operación" id="op" hint="8 dígitos" error={error}>
            <input
              id="op"
              className="field code text-lg!"
              inputMode="numeric"
              maxLength={12}
              value={op}
              onChange={(e) => setOp(e.target.value.replace(/\D/g, ''))}
              aria-invalid={error ? 'true' : undefined}
              disabled={expired}
            />
          </Field>
        </div>
        <button className="btn btn-primary mt-4 w-full" disabled={busy || op.length < 6 || expired || !opened}>
          {busy && <Spinner />} Validar pago
        </button>
        {expired && <Alert tone="warning" className="mt-3">Genera un código nuevo para poder pagar.</Alert>}
      </form>
    </div>
  );
}
