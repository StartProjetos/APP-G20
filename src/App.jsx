import { lazy, Suspense } from 'react';
import Splash from './components/Splash.jsx';
import { Navigate, Route, Routes } from 'react-router-dom';
import { isConfigured } from './firebase.js';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import PendingAccessPage from './pages/PendingAccessPage.jsx';

const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const ProductionPage = lazy(() => import('./pages/ProductionPage.jsx'));
const QueuePage = lazy(() => import('./pages/QueuePage.jsx'));
const NewOperationPage = lazy(() => import('./pages/NewOperationPage.jsx'));
const HistoryPage = lazy(() => import('./pages/HistoryPage.jsx'));
const CompaniesPage = lazy(() => import('./pages/CompaniesPage.jsx'));
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'));
const AuditPage = lazy(() => import('./pages/AuditPage.jsx'));
const UsersPage = lazy(() => import('./pages/UsersPage.jsx'));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx'));

function MissingConfig() {
  return (
    <div className="splash">
      <div className="card" style={{ maxWidth: 560 }}>
        <h2>Configuração pendente</h2>
        <p className="muted" style={{ margin: '8px 0 12px' }}>
          Defina as variáveis <code>VITE_FIREBASE_*</code> (API_KEY, AUTH_DOMAIN, PROJECT_ID, APP_ID) no arquivo <code>.env</code> (veja <code>.env.example</code>)
          ou como secrets do GitHub, e gere o aplicativo novamente.
        </p>
      </div>
    </div>
  );
}

export default function App() {
  if (!isConfigured) return <MissingConfig />;
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/acesso-pendente" element={<PendingAccessPage />} />
        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<DashboardPage />} />
          <Route path="producao" element={<ProductionPage />} />
          <Route path="fila" element={<QueuePage />} />
          <Route path="nova-operacao" element={<ProtectedRoute roles={['conferente']}><NewOperationPage /></ProtectedRoute>} />
          <Route path="historico" element={<HistoryPage />} />
          <Route path="empresas" element={<CompaniesPage />} />
          <Route path="relatorios" element={<ReportsPage />} />
          <Route path="auditoria" element={<AuditPage />} />
          <Route path="usuarios" element={<ProtectedRoute roles={['administrador']}><UsersPage /></ProtectedRoute>} />
          <Route path="configuracoes" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
