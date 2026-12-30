import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import './index.css';
import { AuthProvider } from './lib/auth.jsx';
import Layout, { RequireRole } from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import Home from './pages/Home.jsx';

const Catalog = lazy(() => import('./pages/Catalog.jsx'));
const ProcedureDetail = lazy(() => import('./pages/ProcedureDetail.jsx'));
const Verify = lazy(() => import('./pages/Verify.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const MyRequests = lazy(() => import('./pages/MyRequests.jsx'));
const NewRequest = lazy(() => import('./pages/NewRequest.jsx'));
const RequestDetail = lazy(() => import('./pages/RequestDetail.jsx'));
const PayGateway = lazy(() => import('./pages/PayGateway.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const OfficeInbox = lazy(() => import('./pages/OfficeInbox.jsx'));
const Reports = lazy(() => import('./pages/Reports.jsx'));
const Admin = lazy(() => import('./pages/Admin.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const staff = ['office', 'admin'];

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/pasarela/:paymentCode" element={<PayGateway />} />
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="tramites" element={<Catalog />} />
              <Route path="tramites/:code" element={<ProcedureDetail />} />
              <Route path="verificar" element={<Verify />} />
              <Route path="verificar/:code" element={<Verify />} />
              <Route path="ingresar" element={<Login />} />
              <Route path="registro" element={<Register />} />
              <Route path="tramites/:code/solicitar" element={<RequireRole roles={['student']}><NewRequest /></RequireRole>} />
              <Route path="mis-tramites" element={<RequireRole roles={['student']}><MyRequests /></RequireRole>} />
              <Route path="mis-tramites/:id" element={<RequireRole><RequestDetail /></RequireRole>} />
              <Route path="avisos" element={<RequireRole><Notifications /></RequireRole>} />
              <Route path="oficina" element={<RequireRole roles={staff}><OfficeInbox /></RequireRole>} />
              <Route path="oficina/expedientes/:id" element={<RequireRole roles={staff}><RequestDetail /></RequireRole>} />
              <Route path="oficina/reportes" element={<RequireRole roles={staff}><Reports /></RequireRole>} />
              <Route path="admin/reportes" element={<RequireRole roles={['admin']}><Reports /></RequireRole>} />
              <Route path="admin/mantenimiento" element={<RequireRole roles={['admin']}><Admin /></RequireRole>} />
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
