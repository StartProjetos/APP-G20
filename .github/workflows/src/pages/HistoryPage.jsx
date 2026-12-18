import { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import OperationDetail from '../components/OperationDetail.jsx';
import { listCompanies } from '../services/companies.js';
import { searchOperations } from '../services/operations.js';
import { fmtDate, fmtInt, fmtMinutes, fmtPlate, todayYmd, addDays } from '../utils/format.js';
import { STATUS } from '../utils/constants.js';
import Icon from '../components/Icon.jsx';

const PAGE = 25;

export default function HistoryPage() {
  const [filters, setFilters] = useState({ start: addDays(todayYmd(), -29), end: todayYmd(), companyId: '', driver: '', plate: '', number: '', status: '' });
  const [applied, setApplied] = useState(filters);
  const [rows, setRows] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);
  const [detailId, setDetailId] = useState(null);

  useEffect(() => { listCompanies().then(setCompanies).catch(() => {}); }, []);

  const load = async (f) => {
    setLoading(true); setError('');
    try { setRows(await searchOperations(f)); setPage(0); } catch (e) { setError(e.message); } finally { setLoading(false); }
  };
  useEffect(() => { load(applied); }, [applied]);

  const set = (k) => (e) => setFilters((s) => ({ ...s, [k]: e.target.value }));
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const visible = rows.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div className="page">
      <PageHeader title="Histórico de operações" subtitle="Consulte todas as operações anteriores e abra os detalhes, etapas e correções." />
      <form className="card" onSubmit={(e) => { e.preventDefault(); setApplied({ ...filters }); }}>
        <div className="filters">
          <Field label="Data inicial"><input type="date" value={filters.start} onChange={set('start')} /></Field>
          <Field label="Data final"><input type="date" value={filters.end} onChange={set('end')} /></Field>
          <Field label="Empresa">
            <select value={filters.companyId} onChange={set('companyId')}>
              <option value="">Todas</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name || c.legal_name}{c.active ? '' : ' (inativa)'}</option>)}
            </select>
          </Field>
          <Field label="Motorista"><input type="search" value={filters.driver} onChange={set('driver')} placeholder="Nome" /></Field>
          <Field label="Placa"><input type="search" value={filters.plate} onChange={set('plate')} placeholder="ABC1D23" /></Field>
          <Field label="Nº da operação"><input type="search" inputMode="numeric" value={filters.number} onChange={set('number')} placeholder="123" /></Field>
          <Field label="Status">
            <select value={filters.status} onChange={set('status')}>
              <option value="">Todos</option>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
          <button className="btn btn-primary"><Icon name="search" /> Pesquisar</button>
        </div>
      </form>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title"><h2>{loading ? 'Pesquisando…' : `${rows.length} operação(ões)`}</h2></div>
        {error && <div className="notice notice-error">{error}</div>}
        {!loading && rows.length === 0 && !error && <div className="empty"><h2>Nenhuma operação encontrada</h2><p>Ajuste os filtros e tente novamente.</p></div>}
        {rows.length > 0 && (
          <>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Nº</th><th>Data</th><th>Empresa</th><th>Motorista</th><th>Placa</th><th>Status</th><th className="num">G20 carr./exp.</th><th className="num">Mini carr./exp.</th><th>Tempo total</th></tr></thead>
                <tbody>
                  {visible.map((o) => (
                    <tr key={o.id} className="clickable" onClick={() => setDetailId(o.id)}>
                      <td className="nowrap"><strong>OP-{String(o.op_number).padStart(6, '0')}</strong></td>
                      <td>{fmtDate(o.ref_date)}</td>
                      <td>{o.company_name}</td>
                      <td>{o.driver_name}</td>
                      <td><span className="plate" style={{ fontSize: '.85rem' }}>{fmtPlate(o.truck_plate)}</span></td>
                      <td><StatusBadge status={o.status} /></td>
                      <td className="num">{fmtInt(o.loaded_g20)} / {fmtInt(o.shipped_g20)}</td>
                      <td className="num">{fmtInt(o.loaded_mini)} / {fmtInt(o.shipped_mini)}</td>
                      <td>{fmtMinutes(o.total_minutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="muted">Página {page + 1} de {pages}</span>
              <div className="row">
                <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
                <button className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Próxima</button>
              </div>
            </div>
          </>
        )}
      </div>
      {detailId && <OperationDetail operationId={detailId} onClose={() => setDetailId(null)} onChanged={() => load(applied)} />}
    </div>
  );
}
