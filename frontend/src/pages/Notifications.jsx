import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, MessageCircle } from 'lucide-react';
import { api } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Empty, Field, Loading, PageHeader, Spinner, Toggle, useFetch } from '../components/ui.jsx';

function Preferences() {
  const { updateUser } = useAuth();
  const prefs = useFetch(() => api.get('/auth/me/preferences'), []);
  const [form, setForm] = useState(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    if (prefs.data) {
      setForm({ email_enabled: prefs.data.email_enabled, whatsapp_enabled: prefs.data.whatsapp_enabled, phone: prefs.data.phone ?? '' });
      setConsent(Boolean(prefs.data.whatsapp_consent_at));
    }
  }, [prefs.data]);

  if (!form) return <Loading />;

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.put('/auth/me/preferences', { ...form, phone: form.phone || null, whatsapp_consent: consent });
      updateUser({ phone: r.phone });
      setMsg({ tone: 'success', text: 'Guardamos tus preferencias.' });
    } catch (err) {
      setMsg({ tone: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="sheet space-y-6 p-6">
      <div>
        <h2 className="text-2xl">Cómo quieres recibir los avisos</h2>
        <p className="mt-1 text-sm text-ink-soft">Los avisos dentro de la plataforma siempre están activos.</p>
      </div>
      <Toggle
        id="email-toggle"
        label="Correo electrónico"
        description={`A ${prefs.data.email}`}
        checked={form.email_enabled}
        onChange={(v) => setForm((f) => ({ ...f, email_enabled: v }))}
      />
      <div className="rule pt-6">
        <Toggle
          id="wa-toggle"
          label="WhatsApp"
          description="Un mensaje corto cada vez que tu trámite avanza."
          checked={form.whatsapp_enabled}
          onChange={(v) => setForm((f) => ({ ...f, whatsapp_enabled: v }))}
        />
        {form.whatsapp_enabled && (
          <div className="mt-4 space-y-4 rounded-md bg-paper/70 p-4">
            <Field label="Celular" id="phone" hint="9 dígitos, empieza con 9">
              <div className="flex">
                <span className="grid place-items-center rounded-l-md border border-r-0 border-line-strong bg-paper px-3 text-ink-soft">+51</span>
                <input
                  id="phone"
                  className="field rounded-l-none!"
                  inputMode="tel"
                  maxLength={9}
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/\D/g, '') }))}
                />
              </div>
            </Field>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-4 accent-lacre" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Autorizo a la universidad a usar mi número de celular solo para enviarme avisos de mis trámites (Ley 29733). Puedo desactivarlo cuando quiera.</span>
            </label>
          </div>
        )}
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <button className="btn btn-ink" disabled={busy}>
        {busy && <Spinner />} Guardar preferencias
      </button>
    </form>
  );
}

const CH = { email: [Mail, 'Correo'], whatsapp: [MessageCircle, 'WhatsApp'] };
const ST = { sent: 'Enviado', simulated: 'Simulado', failed: 'Falló', queued: 'En cola' };

export default function Notifications() {
  const { user } = useAuth();
  const { data, loading, error } = useFetch(() => api.get('/notifications'), []);

  useEffect(() => {
    if (data?.unread) api.post('/notifications/read').catch(() => {});
  }, [data]);

  const base = user.role === 'student' ? '/mis-tramites' : '/oficina/expedientes';

  return (
    <div className="mx-auto max-w-6xl px-5 pt-12">
      <PageHeader title="Avisos">Lo que pasó con tus trámites, del más reciente al más antiguo.</PageHeader>
      <div className="grid gap-8 lg:grid-cols-[1fr_24rem]">
        <section>
          {loading ? (
            <Loading />
          ) : error ? (
            <Alert tone="error">{error.message}</Alert>
          ) : data.items.length === 0 ? (
            <Empty title="Todavía no tienes avisos">Cuando presentes un trámite, aquí verás cada paso.</Empty>
          ) : (
            <ul className="sheet divide-y divide-line">
              {data.items.map((n) => (
                <li key={n.id} className={`px-5 py-4 ${!n.is_read ? 'bg-lacre-wash/40' : ''}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold">
                        {!n.is_read && <span className="mr-2 inline-block size-2 rounded-full bg-lacre align-middle" aria-label="Sin leer" />}
                        {n.request_id ? (
                          <Link to={`${base}/${n.request_id}`} className="hover:text-lacre">
                            {n.title}
                          </Link>
                        ) : (
                          n.title
                        )}
                      </p>
                      <p className="mt-0.5 text-[0.9375rem] text-ink-soft">{n.message}</p>
                    </div>
                    <p className="shrink-0 text-sm text-ink-faint">{dateTime(n.created_at)}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="space-y-6">
          <Preferences />
          {data?.deliveries?.length > 0 && (
            <div className="sheet p-5">
              <h2 className="text-xl">Envíos recientes</h2>
              <p className="mt-1 text-sm text-ink-soft">«Simulado» significa que el envío se registró, pero el servidor de pruebas no tiene correo ni WhatsApp conectados.</p>
              <ul className="mt-3 space-y-2 text-sm">
                {data.deliveries.slice(0, 8).map((d, i) => {
                  const [Icon, label] = CH[d.channel] ?? [Mail, d.channel];
                  return (
                    <li key={i} className="flex items-start gap-2">
                      <Icon className="mt-0.5 size-4 shrink-0 text-ink-soft" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate" title={d.title}>
                        {d.title}
                      </span>
                      <span className={`shrink-0 font-medium ${d.status === 'failed' ? 'text-lacre' : d.status === 'sent' ? 'text-visto' : 'text-ink-soft'}`}>
                        {label} · {ST[d.status]}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
