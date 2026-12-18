import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import Field from '../components/Field.jsx';
import Icon from '../components/Icon.jsx';

export default function LoginPage() {
  const { session, role, signIn, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!loading && session) return <Navigate to={role ? '/' : '/acesso-pendente'} replace />;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) { setError('Informe e-mail e senha.'); return; }
    setBusy(true);
    try { await signIn(email, password); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <div className="auth-wrap">
      <section className="auth-hero">
        <div className="row"><img src={`${import.meta.env.BASE_URL}logo-minalba.png`} alt="Minalba — Filial Belém" width="120" height="120" style={{ borderRadius: 12 }} /></div>
        <h1>Gestão de Expedição</h1>
        <p style={{ marginTop: -14, fontWeight: 600 }}>Minalba • Filial Belém</p>
        <p>Controle de produção, fila de carregamento e expedição de garrafões G20 e mini potes de 5 L, com rastreabilidade completa.</p>
        <ul>
          <li>Fila de veículos em tempo real</li>
          <li>Produção, carregado e expedido sempre separados</li>
          <li>Auditoria de todas as correções</li>
          <li>Relatórios em PDF e Excel</li>
        </ul>
      </section>
      <section className="auth-card-wrap">
        <form className="card auth-card" onSubmit={submit} noValidate>
          <div>
            <h2>Entrar</h2>
            <p className="muted">Acesse com o e-mail e a senha fornecidos pela empresa.</p>
          </div>
          {error && <div className="notice notice-error" role="alert"><Icon name="warn" /><span>{error}</span></div>}
          <Field label="E-mail" required>
            <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@empresa.com" autoFocus />
          </Field>
          <Field label="Senha" required>
            <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
        </form>
      </section>
    </div>
  );
}
