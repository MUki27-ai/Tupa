import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 pt-24 text-center">
      <div className="stamp stamp-rejected mx-auto size-28!" style={{ '--tilt': '-10deg' }} aria-hidden="true">
        <span className="font-serif text-3xl font-semibold">404</span>
      </div>
      <h1 className="mt-8 text-3xl">Esta página no existe</h1>
      <p className="mt-2 text-ink-soft">Puede que el enlace esté incompleto. Vuelve al inicio o busca tu trámite en el catálogo.</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link to="/" className="btn btn-ink">Ir al inicio</Link>
        <Link to="/tramites" className="btn btn-quiet">Ver catálogo</Link>
      </div>
    </div>
  );
}
