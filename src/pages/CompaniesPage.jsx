import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { canManageCompanies } from '../auth/permissions.js';
import { useLoader } from '../hooks/usePolling.js';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import Modal from '../components/Modal.jsx';
import Icon from '../components/Icon.jsx';
import ReadOnlyNotice from '../components/ReadOnlyNotice.jsx';
import { useToast } from '../components/Toast.jsx';
import { createCompany, listCompanies, setCompanyActive, updateCompany } from '../services/companies.js';
import { friendlyError } from '../utils/errors.js';
import { fmtCnpj } from '../utils/format.js';
import { isCnpj, maskCnpj, maskPhone, onlyDigits } from '../utils/validators.js';

const blank = { legal_name: '', trade_name: '', cnpj: '', phone: '', contact_person: '', notes: '', active: true };

function CompanyForm({ company, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(company ? { ...blank, ...company, cnpj: company.cnpj ? maskCnpj(company.cnpj) : '' } : blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const save = async () => {
    const err = {};
    if (f.legal_name.trim().length < 2) err.legal_name = 'Informe a razão social ou nome.';
    if (f.cnpj && !isCnpj(f.cnpj)) err.cnpj = 'CNPJ inválido.';
    if (f.phone && onlyDigits(f.phone).length < 10) err.phone = 'Telefone incompleto.';
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      if (company) await updateCompany(company.id, f); else await createCompany(f);
      toast.success(company ? 'Cadastro atualizado.' : 'Empresa cadastrada.');
      onSaved();
    } catch (e) { toast.error(friendlyError(e.original || e)); } finally { setBusy(false); }
  };

  return (
    <Modal title={company ? 'Editar empresa / distribuidor' : 'Nova empresa / distribuidor'} onClose={onClose} locked={busy}
      footer={<><button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></>}>
      <div className="form-grid">
        <Field label="Razão social ou nome" required error={errors.legal_name} className="span-all"><input type="text" value={f.legal_name} onChange={set('legal_name')} /></Field>
        <Field label="Nome fantasia"><input type="text" value={f.trade_name || ''} onChange={set('trade_name')} /></Field>
        <Field label="CNPJ" error={errors.cnpj}><input type="text" inputMode="numeric" value={f.cnpj} onChange={(e) => setF((s) => ({ ...s, cnpj: maskCnpj(e.target.value) }))} placeholder="00.000.000/0000-00" /></Field>
        <Field label="Telefone" error={errors.phone}><input type="tel" value={f.phone || ''} onChange={(e) => setF((s) => ({ ...s, phone: maskPhone(e.target.value) }))} /></Field>
        <Field label="Responsável"><input type="text" value={f.contact_person || ''} onChange={set('contact_person')} /></Field>
        <Field label="Situação"><select value={f.active ? '1' : '0'} onChange={(e) => setF((s) => ({ ...s, active: e.target.value === '1' }))}><option value="1">Ativo</option><option value="0">Inativo</option></select></Field>
        <Field label="Observações" className="span-all"><textarea value={f.notes || ''} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

export default function CompaniesPage() {
  const { role } = useAuth();
  const toast = useToast();
  const write = canManageCompanies(role);
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [editing, setEditing] = useState(undefined); // undefined=fechado, null=novo
  const { data, error, loading, reload } = useLoader(() => listCompanies(), []);

  const rows = useMemo(() => (data || []).filter((c) => {
    if (show === 'active' && !c.active) return false;
    if (show === 'inactive' && c.active) return false;
    const t = q.trim().toLowerCase();
    if (!t) return true;
    return [c.legal_name, c.trade_name, c.cnpj, c.contact_person].some((v) => String(v || '').toLowerCase().includes(t.replace(/[./-]/g, '')) || String(v || '').toLowerCase().includes(t));
  }), [data, q, show]);

  const toggle = async (c) => {
    try { await setCompanyActive(c.id, !c.active); toast.success(c.active ? 'Empresa inativada.' : 'Empresa reativada.'); reload(true); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <div className="page">
      <PageHeader title="Empresas e distribuidores" subtitle="Cadastros inativos deixam de aparecer em novas operações, mas permanecem no histórico."
        actions={write && <button className="btn btn-primary" onClick={() => setEditing(null)}><Icon name="plus" /> Nova empresa</button>} />
      {!write && <ReadOnlyNotice />}
      <div className="card">
        <div className="filters" style={{ marginBottom: 14 }}>
          <Field label="Pesquisar"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, CNPJ ou responsável" /></Field>
          <Field label="Situação"><select value={show} onChange={(e) => setShow(e.target.value)}><option value="all">Todas</option><option value="active">Ativas</option><option value="inactive">Inativas</option></select></Field>
        </div>
        {error && <div className="notice notice-error">{error}</div>}
        {loading && !data ? <div className="center"><div className="spinner" style={{ margin: '20px auto' }} /></div> : rows.length === 0 ? <div className="empty"><h2>Nenhuma empresa encontrada</h2></div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Razão social / nome</th><th>Nome fantasia</th><th>CNPJ</th><th>Telefone</th><th>Responsável</th><th>Situação</th>{write && <th />}</tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.legal_name}</strong></td><td>{c.trade_name || '—'}</td><td className="nowrap">{c.cnpj ? fmtCnpj(c.cnpj) : '—'}</td>
                    <td className="nowrap">{c.phone || '—'}</td><td>{c.contact_person || '—'}</td>
                    <td><span className={`badge ${c.active ? 'badge-green' : 'badge-gray'}`}>{c.active ? 'Ativo' : 'Inativo'}</span></td>
                    {write && (
                      <td className="nowrap">
                        <button className="btn btn-ghost btn-sm" onClick={() => setEditing(c)}><Icon name="edit" size={15} /> Editar</button>{' '}
                        <button className="btn btn-ghost btn-sm" onClick={() => toggle(c)}>{c.active ? 'Inativar' : 'Reativar'}</button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing !== undefined && <CompanyForm company={editing} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(true); }} />}
    </div>
  );
}
