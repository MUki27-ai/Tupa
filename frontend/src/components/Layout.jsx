import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { Loading } from './ui.jsx';

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="Trámites TUPA, inicio">
      <img src="/sello.svg" alt="" className="size-8" />
      <span className="leading-none">
        <span className="block font-serif text-[1.3rem] font-semibold tracking-tight">Trámites TUPA</span>
        <span className="block text-[0.72rem] text-ink-soft">Universidad Nacional de San Antonio Abad del Cusco</span>
      </span>
    </Link>
  );
}

const LINKS = {
  guest: [
    ['/tramites', 'Catálogo de trámites'],
    ['/verificar', 'Verificar documento'],
  ],
  student: [
    ['/mis-tramites', 'Mis trámites'],
    ['/tramites', 'Catálogo'],
    ['/verificar', 'Verificar documento'],
  ],
  office: [
    ['/oficina', 'Bandeja'],
    ['/oficina/reportes', 'Reportes'],
    ['/tramites', 'Catálogo'],
  ],
  admin: [
    ['/admin/reportes', 'Reportes'],
    ['/admin/mantenimiento', 'Mantenimiento'],
    ['/oficina', 'Bandeja'],
    ['/tramites', 'Catálogo'],
  ],
};

function useUnread(user) {
  const [unread, setUnread] = useState(0);
  const { pathname } = useLocation();
  useEffect(() => {
    if (!user) return;
    api
      .get('/notifications')
      .then((d) => setUnread(d.unread))
      .catch(() => {});
  }, [user, pathname]);
  return unread;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const unread = useUnread(user);
  const links = LINKS[user?.role ?? 'guest'];

  useEffect(() => setOpen(false), [pathname]);

  const navCls = ({ isActive }) =>
    `rounded px-1 py-1 text-[0.9375rem] font-medium underline-offset-[6px] decoration-2 ${isActive ? 'text-ink underline decoration-lacre' : 'text-ink-soft hover:text-ink'}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-ink focus:px-3 focus:py-2 focus:text-white">
        Ir al contenido
      </a>
      <div className="h-1 bg-lacre" aria-hidden="true" />
      <header className="border-b border-line bg-paper/95 backdrop-blur supports-[backdrop-filter]:bg-paper/80 sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-5 py-3.5">
          <Logo />
          <nav className="hidden items-center gap-6 md:flex" aria-label="Principal">
            {links.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === '/oficina'} className={navCls}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <>
                <Link to="/avisos" className="relative rounded p-2 text-ink-soft hover:text-ink" aria-label={`Avisos${unread ? `, ${unread} sin leer` : ''}`}>
                  <Bell className="size-5" />
                  {unread > 0 && (
                    <span className="absolute top-0.5 right-0.5 grid min-w-4.5 place-items-center rounded-full bg-lacre px-1 text-[0.68rem] font-bold text-white">{unread}</span>
                  )}
                </Link>
                <div className="text-right leading-tight">
                  <p className="text-sm font-semibold">{user.full_name.split(' ').slice(0, 2).join(' ')}</p>
                  <p className="text-xs text-ink-soft">{user.role === 'student' ? `Código ${user.code}` : user.role === 'admin' ? 'Administración' : user.office_name}</p>
                </div>
                <button
                  type="button"
                  className="rounded p-2 text-ink-soft hover:text-lacre"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                  aria-label="Cerrar sesión"
                  title="Cerrar sesión"
                >
                  <LogOut className="size-5" />
                </button>
              </>
            ) : (
              <>
                <Link to="/ingresar" className="btn btn-quiet">
                  Ingresar
                </Link>
                <Link to="/registro" className="btn btn-ink">
                  Crear cuenta
                </Link>
              </>
            )}
          </div>
          <button type="button" className="rounded p-2 md:hidden" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="menu-movil" aria-label="Menú">
            {open ? <X className="size-6" /> : <Menu className="size-6" />}
          </button>
        </div>
        {open && (
          <nav id="menu-movil" className="border-t border-line px-5 pb-5 md:hidden" aria-label="Principal">
            <ul className="flex flex-col py-2">
              {links.map(([to, label]) => (
                <li key={to}>
                  <NavLink to={to} end={to === '/oficina'} className={({ isActive }) => `block py-2.5 font-medium ${isActive ? 'text-lacre' : ''}`}>
                    {label}
                  </NavLink>
                </li>
              ))}
              {user && (
                <li>
                  <NavLink to="/avisos" className="block py-2.5 font-medium">
                    Avisos {unread > 0 && `(${unread})`}
                  </NavLink>
                </li>
              )}
            </ul>
            {user ? (
              <button
                type="button"
                className="btn btn-quiet w-full"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
              >
                Cerrar sesión
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link to="/ingresar" className="btn btn-quiet">
                  Ingresar
                </Link>
                <Link to="/registro" className="btn btn-ink">
                  Crear cuenta
                </Link>
              </div>
            )}
          </nav>
        )}
      </header>
      <main id="contenido" className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-20 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-sm text-ink-soft sm:flex-row sm:justify-between">
          <p>Plataforma de trámites del TUPA · Proyecto académico de Desarrollo de Software I, 2026-II.</p>
          <p>
            Montos y plazos referenciales. <Link to="/verificar" className="btn-link">Verificar un documento</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}

/** Protege rutas por rol. */
export function RequireRole({ roles, children }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/ingresar" replace state={{ from: location.pathname }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
