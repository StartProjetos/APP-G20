import { useState } from 'react';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import AuditDiff from '../components/AuditDiff.jsx';
import Icon from '../components/Icon.jsx';
import { useLoader } from '../hooks/usePolling.js';
import { listAudit } from '../services/audit.js';
import { addDays, todayYmd } from '../utils/format.js';
import { AUDIT_ACTIONS, AUDIT_TABLES } from '../utils/constants.js';

const PAGE = 30;

export default function AuditPage() {
  const [f, setF] = useState({ start: addDays(todayYmd(), -6), end: todayYmd(), table: '', action: 'CORRECTION', user: '' });
  const [applied, setApplied] = useState(f);
  const [page, setPage] = useState(0);
  const { data, error, loading } = useLoader(async () => { setPage(0); return listAudit(applied); }, [applied]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const rows = data || [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));

  return (
    <div className="page">
      <PageHeader title="Auditoria" subtitle="Registro imutável de lançamentos, etapas do fluxo e correções: quem, quando, o que mudou e por quê." />
      <form className="card" onSubmit={(e) => { e.preventDefault(); setApplied({ ...f }); }}>
        <div className="filters">
          <Field label="Data inicial"><input type="date" value={f.start} onChange={set('start')} /></Field>
          <Field label="Data final"><input type="date" value={f.end} onChange={set('end')} /></Field>
          <Field label="Registro"><select value={f.table} onChange={set('table')}><option value="">Todos</option>{Object.entries(AUDIT_TABLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Tipo"><select value={f.action} onChange={set('action')}><option value="">Todos</option>{Object.entries(AUDIT_ACTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Usuário"><input type="search" value={f.user} onChange={set('user')} placeholder="Nome" /></Field>
          <button className="btn btn-primary"><Icon name="search" /> Filtrar</button>
        </div>
      </form>
      <div className="stack" style={{ marginTop: 16 }}>
        {error && <div className="notice notice-error">{error}</div>}
        {loading && <div className="center"><div className="spinner" style={{ margin: '20px auto' }} /></div>}
        {!loading && rows.length === 0 && <div className="card empty"><h2>Nenhum registro</h2><p>Nenhum evento de auditoria para os filtros informados.</p></div>}
        {rows.slice(page * PAGE, page * PAGE + PAGE).map((a) => <AuditDiff key={a.id} entry={a} />)}
        {rows.length > PAGE && (
          <div className="pager">
            <span className="muted">{rows.length} registros • página {page + 1} de {pages}</span>
            <div className="row">
              <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
              <button className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Próxima</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
