import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import Icon from '../components/Icon.jsx';
import { useToast } from '../components/Toast.jsx';
import { listCompanies } from '../services/companies.js';
import { REPORTS, describeFilters, runReport } from '../services/reports.js';
import { exportPdf, exportXlsx } from '../utils/export.js';
import { addDays, fmtDate, todayYmd } from '../utils/format.js';
import { PRODUCTS, STATUS } from '../utils/constants.js';

const PREVIEW_LIMIT = 200;

export default function ReportsPage() {
  const { profile } = useAuth();
  const toast = useToast();
  const [reportId, setReportId] = useState(REPORTS[0].id);
  const [f, setF] = useState({ start: addDays(todayYmd(), -29), end: todayYmd(), companyId: '', driver: '', plate: '', product: '', status: '' });
  const [companies, setCompanies] = useState([]);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { listCompanies().then(setCompanies).catch(() => {}); }, []);
  useEffect(() => { setResult(null); setError(''); }, [reportId]);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const current = REPORTS.find((r) => r.id === reportId);

  const generate = async (e) => {
    e?.preventDefault();
    if (f.start > f.end) { setError('A data inicial não pode ser maior que a final.'); return; }
    setBusy(true); setError('');
    try {
      const r = await runReport(reportId, f);
      setResult({ ...r, filtersUsed: { ...f }, generatedAt: new Date() });
    } catch (err) { setError(err.message); setResult(null); } finally { setBusy(false); }
  };

  const doExport = async (kind) => {
    if (!result) return;
    setExporting(kind);
    try {
      const payload = {
        title: result.def.title,
        period: `${fmtDate(result.filtersUsed.start)} a ${fmtDate(result.filtersUsed.end)}`,
        filters: describeFilters(result.filtersUsed, companies),
        user: profile?.full_name || profile?.email,
        columns: result.columns, rows: result.rows, totals: result.totals,
      };
      if (kind === 'pdf') await exportPdf(payload); else await exportXlsx(payload);
      toast.success(kind === 'pdf' ? 'PDF gerado.' : 'Planilha Excel gerada.');
    } catch (err) { toast.error(`Falha ao exportar: ${err.message}`); } finally { setExporting(''); }
  };

  const isOps = current.source === 'ops';

  return (
    <div className="page">
      <PageHeader title="Relatórios" subtitle="Selecione o relatório, defina os filtros, gere e exporte em PDF ou Excel." />
      <div className="report-list" style={{ marginBottom: 16 }}>
        {REPORTS.map((r, i) => (
          <button key={r.id} className={`report-item ${r.id === reportId ? 'active' : ''}`} onClick={() => setReportId(r.id)}>
            <span className="n">{i + 1}</span>{r.title}
          </button>
        ))}
      </div>

      <form className="card" onSubmit={generate}>
        <div className="card-title"><h2>{current.title}</h2></div>
        <div className="filters">
          <Field label="Data inicial"><input type="date" value={f.start} max={f.end} onChange={set('start')} /></Field>
          <Field label="Data final"><input type="date" value={f.end} min={f.start} onChange={set('end')} /></Field>
          {isOps && (
            <>
              <Field label="Empresa / distribuidor">
                <select value={f.companyId} onChange={set('companyId')}><option value="">Todas</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name || c.legal_name}</option>)}</select>
              </Field>
              <Field label="Motorista"><input type="search" value={f.driver} onChange={set('driver')} /></Field>
              <Field label="Placa"><input type="search" value={f.plate} onChange={set('plate')} /></Field>
            </>
          )}
          {current.source !== 'audit' && (
            <Field label="Produto"><select value={f.product} onChange={set('product')}><option value="">Todos</option>{Object.entries(PRODUCTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          )}
          {current.id === 'viagens' && (
            <Field label="Status"><select value={f.status} onChange={set('status')}><option value="">Todos</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          )}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Gerando…' : 'Gerar relatório'}</button>
        </div>
        {isOps && current.id !== 'viagens' && <p className="legend-note" style={{ marginTop: 10 }}>Relatórios de expedição consideram somente veículos com status Expedido, na data de saída.</p>}
      </form>

      {error && <div className="notice notice-error" style={{ marginTop: 16 }}>{error}</div>}

      {result && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-title">
            <div>
              <h2>{result.def.title}</h2>
              <p className="muted">Período: {fmtDate(result.filtersUsed.start)} a {fmtDate(result.filtersUsed.end)} • {result.rows.length} linha(s)</p>
            </div>
            <div className="row">
              <button className="btn btn-ghost" onClick={() => doExport('pdf')} disabled={!!exporting}><Icon name="pdf" /> {exporting === 'pdf' ? 'Gerando…' : 'Exportar PDF'}</button>
              <button className="btn btn-ghost" onClick={() => doExport('xlsx')} disabled={!!exporting}><Icon name="excel" /> {exporting === 'xlsx' ? 'Gerando…' : 'Exportar Excel'}</button>
            </div>
          </div>
          {result.rows.length === 0 ? <div className="empty"><h2>Sem dados</h2><p>Nenhum registro para os filtros informados.</p></div> : (
            <>
              <div className="table-wrap" style={{ maxHeight: 520 }}>
                <table>
                  <thead><tr>{result.columns.map((c) => <th key={c.key} className={c.type === 'number' ? 'num' : ''}>{c.label}</th>)}</tr></thead>
                  <tbody>
                    {result.rows.slice(0, PREVIEW_LIMIT).map((r, i) => (
                      <tr key={i}>{result.columns.map((c) => <td key={c.key} className={c.type === 'number' ? 'num' : ''}>{c.fmt ? c.fmt(r[c.key], r) : (r[c.key] ?? '')}</td>)}</tr>
                    ))}
                  </tbody>
                  {result.totals && (
                    <tfoot>
                      <tr>{result.columns.map((c, i) => <td key={c.key} className={c.type === 'number' ? 'num' : ''}>{result.totals[c.key] !== undefined ? (c.fmt ? c.fmt(result.totals[c.key], result.totals) : result.totals[c.key]) : (i === 0 ? 'TOTAL' : '')}</td>)}</tr>
                    </tfoot>
                  )}
                </table>
              </div>
              {result.rows.length > PREVIEW_LIMIT && <p className="legend-note" style={{ marginTop: 8 }}>Exibindo as primeiras {PREVIEW_LIMIT} linhas. A exportação contém todas as {result.rows.length}.</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
