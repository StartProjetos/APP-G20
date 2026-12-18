import { Navigate, useLocation } from 'react-router-dom';
import Splash from '../components/Splash.jsx';
import { useAuth } from './AuthContext.jsx';

// Exige sessão ativa e perfil ativo. `roles` restringe por perfil (opcional).
export default function ProtectedRoute({ children, roles }) {
  const { session, role, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!role) return <Navigate to="/acesso-pendente" replace />;
  if (roles && !roles.includes(role)) {
    return (
      <div className="page">
        <div className="card empty">
          <h2>Acesso restrito</h2>
          <p>Seu perfil não tem permissão para acessar esta área.</p>
        </div>
      </div>
    );
  }
  return children;
}
