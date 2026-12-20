import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import Icon from '../components/Icon.jsx';
import { useToast } from '../components/Toast.jsx';
import Modal from '../components/Modal.jsx';
import { canPurge } from '../auth/permissions.js';
import { purgeAllData } from '../services/admin.js';
import { changePassword, updateOwnName } from '../services/users.js';
import { resetProfileNamesCache } from '../hooks/useProfiles.js';
import { APP_NAME, APP_VERSION, IDLE_LOGOUT_MINUTES, ROLES, TIMEZONE } from '../utils/constants.js';

export default function SettingsPage() {
  const { profile, user, role, refreshProfile } = useAuth();
  const toast = useToast();
  const [name, setName] = useState(profile?.full_name || '');
  const [pw, setPw] = useState({ a: '', b: '' });
  const [busy, setBusy] = useState('');
  const [installEvt, setInstallEvt] = useState(null);
  const [purgeOpen, setPurgeOpen] = useState(false);
  const [purge, setPurge] = useState({ word: '', reason: '' });
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;

  useEffect(() => {
    const h = (e) => { e.preventDefault(); setInstallEvt(e); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  const saveName = async (e) => {
    e.preventDefault();
    if (name.trim().length < 3) { toast.error('Informe seu nome completo.'); return; }
    setBusy('name');
    try { await updateOwnName(profile.id, name.trim()); resetProfileNamesCache(); await refreshProfile(); toast.success('Nome atualizado.'); }
    catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };

  const savePw = async (e) => {
    e.preventDefault();
    if (pw.a.length < 8) { toast.error('A senha deve ter ao menos 8 caracteres.'); return; }
    if (pw.a !== pw.b) { toast.error('As senhas não conferem.'); return; }
    setBusy('pw');
    try { await changePassword(pw.a); setPw({ a: '', b: '' }); toast.success('Senha alterada.'); }
    catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };

  const install = async () => {
    if (!installEvt) return;
    installEvt.prompt();
    await installEvt.userChoice;
    setInstallEvt(null);
  };

  const doPurge = async () => {
    setBusy('purge');
    try {
      const r = await purgeAllData(purge.reason);
      toast.success(`Dados limpos: ${r.operations} operação(ões), ${r.production_records} lançamento(s) de produção, ${r.stock_counts} contagem(ns).`);
      setPurgeOpen(false); setPurge({ word: '', reason: '' });
    } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };

  return (
    <div className="page">
      <PageHeader title="Configurações" subtitle="Seus dados, senha e informações do aplicativo." />
      <div className="grid grid-2">
        <div className="stack">
          <form className="card" onSubmit={saveName}>
            <div className="card-title"><h2>Meus dados</h2></div>
            <div className="stack">
              <Field label="Nome"><input type="text" value={name} onChange={(e) => setName(e.target.value)} /></Field>
              <dl className="kv">
                <div><dt>E-mail</dt><dd>{user?.email}</dd></div>
                <div><dt>Perfil de acesso</dt><dd>{ROLES[role]}</dd></div>
              </dl>
              <div className="form-actions" style={{ margin: 0 }}><button className="btn btn-primary" disabled={busy === 'name'}>Salvar nome</button></div>
            </div>
          </form>
          <form className="card" onSubmit={savePw}>
            <div className="card-title"><h2>Alterar senha</h2></div>
            <div className="stack">
              <Field label="Nova senha" hint="Mínimo de 8 caracteres."><input type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw((s) => ({ ...s, a: e.target.value }))} /></Field>
              <Field label="Confirmar nova senha"><input type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw((s) => ({ ...s, b: e.target.value }))} /></Field>
              <div className="form-actions" style={{ margin: 0 }}><button className="btn btn-primary" disabled={busy === 'pw'}>Alterar senha</button></div>
            </div>
          </form>
        </div>
        <div className="stack">
          <div className="card">
            <div className="card-title"><h2>Aplicativo</h2></div>
            <dl className="kv" style={{ marginBottom: 14 }}>
              <div><dt>Sistema</dt><dd>{APP_NAME}</dd></div>
              <div><dt>Versão</dt><dd>{APP_VERSION}</dd></div>
              <div><dt>Fuso horário</dt><dd>{TIMEZONE} (Belém)</dd></div>
              <div><dt>Logout automático</dt><dd>{IDLE_LOGOUT_MINUTES} min sem uso</dd></div>
            </dl>
            {standalone ? (
              <div className="notice notice-info"><Icon name="check" /><span>Aplicativo instalado neste dispositivo.</span></div>
            ) : installEvt ? (
              <button className="btn btn-primary" onClick={install}><Icon name="phone" /> Instalar aplicativo neste dispositivo</button>
            ) : (
              <div className="notice notice-info"><Icon name="phone" /><span>Para instalar no Android: abra no Chrome, toque nos três pontos (⋮) e em <strong>Instalar aplicativo</strong> / <strong>Adicionar à tela inicial</strong>.</span></div>
            )}
          </div>
          <div className="card">
            <div className="card-title"><h2>Funcionamento offline</h2></div>
            <p className="muted">
              O aplicativo precisa de internet para registrar e consultar dados. O modo offline com fila local e sincronização
              <strong> ainda não está implementado</strong>; a arquitetura (camada única de serviços em <code>src/services</code>, identificadores de requisição
              idempotentes e funções atômicas no banco) já está preparada para isso numa próxima etapa.
            </p>
          </div>
          {canPurge(role) && (
            <div className="card" style={{ borderColor: '#f3b7b7' }}>
              <div className="card-title"><h2>Zona de perigo — limpar dados lançados</h2></div>
              <p className="muted" style={{ marginBottom: 10 }}>
                Apaga <strong>todas as operações, a produção e as contagens de estoque</strong> já lançadas, e zera a numeração das operações.
                Empresas e usuários são mantidos. A limpeza fica registrada na auditoria (a auditoria anterior é preservada). <strong>Não há como desfazer.</strong>
              </p>
              <button className="btn btn-danger" onClick={() => setPurgeOpen(true)}>Limpar todos os dados lançados</button>
            </div>
          )}
        </div>
      </div>
      {purgeOpen && (
        <Modal title="Confirmar limpeza de dados" onClose={() => setPurgeOpen(false)} locked={busy === 'purge'}
          footer={(
            <>
              <button className="btn btn-ghost" onClick={() => setPurgeOpen(false)} disabled={busy === 'purge'}>Cancelar</button>
              <button className="btn btn-danger" onClick={doPurge} disabled={busy === 'purge' || purge.word !== 'LIMPAR' || purge.reason.trim().length < 5}>
                {busy === 'purge' ? 'Limpando…' : 'Limpar definitivamente'}
              </button>
            </>
          )}>
          <div className="stack">
            <div className="notice notice-error" role="alert"><span>Esta ação apaga operações, produção e contagens de estoque de todos os usuários e não pode ser desfeita.</span></div>
            <Field label="Motivo da limpeza" required><textarea value={purge.reason} onChange={(e) => setPurge((p) => ({ ...p, reason: e.target.value }))} placeholder="Ex.: Fim da fase de testes." /></Field>
            <Field label="Digite LIMPAR para confirmar" required><input type="text" value={purge.word} onChange={(e) => setPurge((p) => ({ ...p, word: e.target.value }))} autoComplete="off" /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
