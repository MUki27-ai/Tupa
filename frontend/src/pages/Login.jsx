import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { homeFor, useAuth } from '../lib/auth.jsx';
import { Alert, Field, PasswordInput, Spinner } from '../components/ui.jsx';

const DEMO = [
  ['Estudiante', 'lucia@tupa.test', 'Estudiante123'],
  ['Oficina', 'tramite@tupa.test', 'Oficina123'],
  ['Administración', 'admin@tupa.test', 'Admin1234'],
];

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const from = useLocation().state?.from;

  if (user) return <Navigate to={from ?? homeFor(user)} replace />;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(email, password);
      navigate(from && u.role === 'student' ? from : homeFor(u), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-10 px-5 pt-14 md:grid-cols-[1fr_18rem]">
      <div className="sheet mx-auto w-full max-w-md p-7 sm:p-9 md:mx-0">
        <h1 className="text-3xl">Ingresar</h1>
        <p className="mt-1 text-ink-soft">Con el correo que registraste en la plataforma.</p>
        <form className="mt-7 space-y-5" onSubmit={submit} noValidate>
          {error && <Alert tone="error">{error}</Alert>}
          <Field label="Correo" id="email">
            <input id="email" type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </Field>
          <Field label="Contraseña" id="password">
            <PasswordInput
              id="password"
              visible={showPassword}
              onToggle={() => setShowPassword((v) => !v)}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <button className="btn btn-primary w-full" disabled={busy || !email || !password}>
            {busy && <Spinner />} Ingresar
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-ink-soft">
          ¿Primera vez? <Link to="/registro" className="btn-link">Crea tu cuenta de estudiante</Link>
        </p>
      </div>
      <aside className="text-sm">
        <h2 className="text-xl">Cuentas de prueba</h2>
        <p className="mt-1 text-ink-soft">Para revisar el sistema en local. Toca una para llenar el formulario.</p>
        <ul className="mt-4 space-y-2">
          {DEMO.map(([role, e, p]) => (
            <li key={e}>
              <button
                type="button"
                className="w-full rounded-md border border-line-strong bg-sheet px-3.5 py-2.5 text-left hover:border-ink"
                onClick={() => {
                  setEmail(e);
                  setPassword(p);
                }}
              >
                <span className="block font-semibold">{role}</span>
                <span className="code block text-[0.8rem] text-ink-soft">{e}</span>
                <span className="code block text-[0.8rem] text-ink-faint">{p}</span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
