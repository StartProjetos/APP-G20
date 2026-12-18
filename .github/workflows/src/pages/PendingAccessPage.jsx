import { Navigate } from 'react-router-dom';
import Splash from '../components/Splash.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

export default function PendingAccessPage() {
  const { session, role, profile, profileError, signOut, refreshProfile, loading } = useAuth();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/login" replace />;
  if (role) return <Navigate to="/" replace />;
  return (
    <div className="splash">
      <div className="card" style={{ maxWidth: 520, display: 'grid', gap: 12 }}>
        <h2>Acesso aguardando liberação</h2>
        <p className="muted">
          {profileError
            ? profileError
            : profile && !profile.active
              ? 'Seu usuário foi criado, mas ainda não foi ativado. Peça ao Conferente de Produção (ou ao administrador do sistema) para ativar o acesso e definir seu perfil.'
              : 'Não foi possível carregar o seu perfil de acesso. Tente novamente ou contate o administrador.'}
        </p>
        <div className="row">
          <button className="btn btn-primary" onClick={refreshProfile}>Verificar novamente</button>
          <button className="btn btn-ghost" onClick={signOut}>Sair</button>
        </div>
      </div>
    </div>
  );
}
