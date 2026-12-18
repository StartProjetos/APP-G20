import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { useLoader } from '../hooks/usePolling.js';
import { resetProfileNamesCache } from '../hooks/useProfiles.js';
import PageHeader from '../components/PageHeader.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../components/Toast.jsx';
import { listProfiles, updateAccess } from '../services/users.js';
import { ROLES } from '../utils/constants.js';
import { fmtDateTime } from '../utils/format.js';

export default function UsersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useLoader(() => listProfiles(), []);
  const [pending, setPending] = useState(null); // { profile, role, active }
  const [busy, setBusy] = useState(false);

  const apply = async () => {
    setBusy(true);
    try {
      await updateAccess(pending.profile.id, { role: pending.role, active: pending.active });
      toast.success('Acesso atualizado.');
      resetProfileNamesCache();
      setPending(null);
      reload(true);
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <PageHeader title="Usuários e permissões" subtitle="Defina o perfil de cada usuário e ative ou desative o acesso." />
      <div className="notice notice-info">
        <span>
          Novos usuários são criados no Firebase (<strong>Authentication → Users → Add user</strong>), aparecem aqui após o primeiro login e ficam <strong>inativos</strong> até que você ative aqui
          e escolha o perfil. Por segurança, ninguém pode alterar o próprio perfil de acesso.
        </span>
      </div>
      {error && <div className="notice notice-error">{error}</div>}
      <div className="card">
        {loading && !data ? <div className="center"><div className="spinner" style={{ margin: '20px auto' }} /></div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th>Criado em</th><th /></tr></thead>
              <tbody>
                {(data || []).map((p) => {
                  const self = p.id === user?.id;
                  return (
                    <tr key={p.id}>
                      <td><strong>{p.full_name || '—'}</strong>{self && <span className="badge badge-blue" style={{ marginLeft: 8 }}>você</span>}</td>
                      <td>{p.email}</td>
                      <td>
                        <select value={p.role} disabled={self} onChange={(e) => setPending({ profile: p, role: e.target.value, active: p.active })} aria-label={`Perfil de ${p.full_name}`}>
                          {Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      </td>
                      <td><span className={`badge ${p.active ? 'badge-green' : 'badge-yellow'}`}>{p.active ? 'Ativo' : 'Aguardando ativação'}</span></td>
                      <td>{fmtDateTime(p.created_at)}</td>
                      <td>
                        {!self && <button className="btn btn-ghost btn-sm" onClick={() => setPending({ profile: p, role: p.role, active: !p.active })}>{p.active ? 'Desativar' : 'Ativar'}</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {pending && (
        <ConfirmDialog title="Confirmar alteração de acesso" busy={busy} onCancel={() => setPending(null)} onConfirm={apply} danger={!pending.active}>
          <p>
            Usuário: <strong>{pending.profile.full_name || pending.profile.email}</strong><br />
            Perfil: <strong>{ROLES[pending.role]}</strong><br />
            Situação: <strong>{pending.active ? 'Ativo' : 'Desativado'}</strong>
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
