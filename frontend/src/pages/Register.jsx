import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { Alert, Field, PasswordInput, Spinner } from '../components/ui.jsx';

const SCHOOLS = [
  'Escuela Profesional de Ingeniería Informática y de Sistemas',
  'Escuela Profesional de Ingeniería Civil',
  'Escuela Profesional de Ingeniería Eléctrica',
  'Escuela Profesional de Ingeniería Electrónica',
  'Escuela Profesional de Ingeniería Mecánica',
  'Escuela Profesional de Arquitectura',
  'Escuela Profesional de Derecho',
  'Escuela Profesional de Economía',
  'Escuela Profesional de Contabilidad',
  'Escuela Profesional de Educación',
  'Escuela Profesional de Enfermería',
  'Escuela Profesional de Medicina Humana',
  'Escuela Profesional de Turismo',
];

export default function Register() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', code: '', dni: '', email: '', school: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  if (user) return <Navigate to="/mis-tramites" replace />;

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const inv = (k) => ({ 'aria-invalid': errors[k] ? 'true' : undefined, 'aria-describedby': errors[k] ? `${k}-error` : undefined });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await register(form);
      navigate('/mis-tramites', { replace: true });
    } catch (err) {
      setErrors(err.fields ?? {});
      setError(err.status === 409 ? 'Ya existe una cuenta con ese código, DNI o correo.' : err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-5 pt-12">
      <h1 className="text-[2.25rem]">Crear cuenta de estudiante</h1>
      <p className="mt-2 text-ink-soft">Usaremos estos datos para llenar tus solicitudes. Los guardamos según la Ley 29733 de protección de datos personales.</p>
      <form className="sheet mt-8 grid gap-5 p-7 sm:grid-cols-2 sm:p-9" onSubmit={submit} noValidate>
        {error && <Alert tone="error" className="sm:col-span-2">{error}</Alert>}
        <div className="sm:col-span-2">
          <Field label="Nombres y apellidos" id="full_name" error={errors.full_name}>
            <input id="full_name" className="field" value={form.full_name} onChange={set('full_name')} autoComplete="name" {...inv('full_name')} />
          </Field>
        </div>
        <Field label="Código de estudiante" id="code" hint="6 dígitos" error={errors.code}>
          <input id="code" className="field code" inputMode="numeric" maxLength={6} value={form.code} onChange={set('code')} {...inv('code')} />
        </Field>
        <Field label="DNI" id="dni" hint="8 dígitos" error={errors.dni}>
          <input id="dni" className="field code" inputMode="numeric" maxLength={8} value={form.dni} onChange={set('dni')} {...inv('dni')} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Escuela profesional" id="school" error={errors.school}>
            <select id="school" className="field" value={form.school} onChange={set('school')} {...inv('school')}>
              <option value="">Elige tu escuela</option>
              {SCHOOLS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Correo" id="email" hint="Aquí te llegarán los avisos" error={errors.email}>
          <input id="email" type="email" className="field" value={form.email} onChange={set('email')} autoComplete="email" {...inv('email')} />
        </Field>
        <Field label="Contraseña" id="password" hint="8 caracteres o más, con letras y números" error={errors.password}>
          <PasswordInput
            id="password"
            visible={showPassword}
            onToggle={() => setShowPassword((v) => !v)}
            value={form.password}
            onChange={set('password')}
            autoComplete="new-password"
            {...inv('password')}
          />
        </Field>
        <div className="flex flex-wrap items-center justify-between gap-4 sm:col-span-2">
          <p className="text-sm text-ink-soft">
            ¿Ya tienes cuenta? <Link to="/ingresar" className="btn-link">Ingresa</Link>
          </p>
          <button className="btn btn-primary" disabled={busy}>
            {busy && <Spinner />} Crear cuenta
          </button>
        </div>
      </form>
    </div>
  );
}
