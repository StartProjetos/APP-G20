import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { canWrite } from '../auth/permissions.js';
import { useLoader } from '../hooks/usePolling.js';
import { useProfileNames } from '../hooks/useProfiles.js';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import Modal from '../components/Modal.jsx';
import StatCard from '../components/StatCard.jsx';
import StockPanel from '../components/StockPanel.jsx';
import PeriodPicker, { resolvePeriod } from '../components/PeriodPicker.jsx';
import ReadOnlyNotice from '../components/ReadOnlyNotice.jsx';
import { useToast } from '../components/Toast.jsx';
import { correctProduction, createProduction, listProduction } from '../services/production.js';
import { getDaily } from '../services/dashboard.js';
import { friendlyError } from '../utils/errors.js';
import { addDays, fmtDate, fmtDateTime, fmtInt, monthStartYmd, newUuid, todayYmd } from '../utils/format.js';
import { toInt } from '../utils/validators.js';
import { PRODUCTS, PRODUCT_SHORT, SHIFTS } from '../utils/constants.js';

const sum = (rows, fn) => rows.reduce((a, r) => a + (fn(r) ? r.quantity : 0), 0);

function CorrectionModal({ record, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ production_date: record.production_date, shift: record.shift, product: record.product, quantity: String(record.quantity), notes: record.notes || '' });
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const save = async () => {
    const q = toInt(f.quantity);
    if (Number.isNaN(q) || q < 0) { setError('Quantidade inválida.'); return; }
    if (reason.trim().length < 5) { setError('Informe o motivo da correção (mínimo de 5 caracteres).'); return; }
    setBusy(true);
    try {
      await correctProduction(record.id, { ...f, quantity: q }, reason.trim());
      toast.success('Correção registrada e auditada.');
      onSaved();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Corrigir lançamento de produção" onClose={onClose} locked={busy}
      footer={<><button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Salvando…' : 'Salvar correção'}</button></>}>
      <div className="stack">
        {error && <div className="notice notice-error" role="alert"><span>{error}</span></div>}
        <div className="form-grid">
          <Field label="Data / turno / produto" className="span-all"><input type="text" disabled value={`${fmtDate(f.production_date)} • ${SHIFTS[f.shift]} • ${PRODUCTS[f.product]}`} /></Field>
          <Field label="Quantidade"><input className="qty-input" type="number" min="0" step="1" inputMode="numeric" value={f.quantity} onChange={set('quantity')} /></Field>
          <Field label="Observações" className="span-all"><textarea value={f.notes} onChange={set('notes')} /></Field>
        </div>
        <Field label="Motivo da correção" required><textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: Quantidade lançada com erro de digitação." /></Field>
        <p className="muted">Para corrigir data, turno ou produto: zere a quantidade deste lançamento (com o motivo) e crie o lançamento correto.</p>
      </div>
    </Modal>
  );
}

export default function ProductionPage() {
  const { role } = useAuth();
  const toast = useToast();
  const names = useProfileNames();
  const write = canWrite(role);

  const [period, setPeriod] = useState('mes');
  const [custom, setCustom] = useState({ start: monthStartYmd(), end: todayYmd() });
  const [fProduct, setFProduct] = useState('');
  const [fShift, setFShift] = useState('');
  const { start, end } = resolvePeriod(period, custom);

  const [form, setForm] = useState({ production_date: todayYmd(), shift: 'manha', product: 'G20', quantity: '', notes: '' });
  const [requestId, setRequestId] = useState(newUuid);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [stockKey, setStockKey] = useState(0);

  const list = useLoader(() => listProduction({ start, end, product: fProduct, shift: fShift }), [start, end, fProduct, fShift]);
  const month = useLoader(() => listProduction({ start: monthStartYmd(), end: todayYmd() }), []);
  const daily = useLoader(() => {
    const s = start < addDays(end, -61) ? addDays(end, -61) : start;
    return getDaily(s, end);
  }, [start, end]);

  const rows = list.data || [];
  const today = todayYmd();
  const monthRows = month.data || [];
  const byShift = useMemo(() => Object.keys(SHIFTS).map((s) => ({
    shift: s,
    g20: sum(rows, (r) => r.shift === s && r.product === 'G20'),
    mini: sum(rows, (r) => r.shift === s && r.product === 'MINI5'),
  })), [rows]);

  const setF = (k) => (e) => setForm((s) => ({ ...s, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const q = toInt(form.quantity);
    const err = {};
    if (!form.production_date) err.production_date = 'Informe a data.';
    if (form.production_date > todayYmd(1)) err.production_date = 'Data futura não é permitida.';
    if (!form.quantity || Number.isNaN(q) || q <= 0) err.quantity = 'Informe uma quantidade maior que zero.';
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      await createProduction({ ...form, quantity: q }, requestId);
      toast.success('Produção registrada.');
      setForm((s) => ({ ...s, quantity: '', notes: '' }));
      setRequestId(newUuid());
      list.reload(true); month.reload(true); daily.reload(true); setStockKey((k) => k + 1);
    } catch (e2) { toast.error(friendlyError(e2.original || e2)); } finally { setBusy(false); }
  };

  const refreshAll = () => { list.reload(true); month.reload(true); daily.reload(true); setStockKey((k) => k + 1); };

  return (
    <div className="page">
      <PageHeader title="Produção" subtitle="Produção efetivamente realizada, por produto e turno — independente da expedição." />
      {!write && <ReadOnlyNotice />}

      <StockPanel refreshKey={stockKey} />

      <div className="grid grid-stats" style={{ marginBottom: 16 }}>
        <StatCard label="G20 hoje" value={fmtInt(sum(monthRows, (r) => r.production_date === today && r.product === 'G20'))} icon="factory" tone="blue" />
        <StatCard label="Mini potes hoje" value={fmtInt(sum(monthRows, (r) => r.production_date === today && r.product === 'MINI5'))} icon="factory" tone="blue" />
        <StatCard label="G20 no mês" value={fmtInt(sum(monthRows, (r) => r.product === 'G20'))} icon="factory" tone="green" />
        <StatCard label="Mini potes no mês" value={fmtInt(sum(monthRows, (r) => r.product === 'MINI5'))} icon="factory" tone="green" />
      </div>

      {write && (
        <form className="card" onSubmit={submit} noValidate style={{ marginBottom: 16 }}>
          <div className="card-title"><h2>Lançar produção</h2></div>
          <div className="form-grid">
            <Field label="Data da produção" required error={errors.production_date}><input type="date" value={form.production_date} onChange={setF('production_date')} /></Field>
            <Field label="Turno" required><select value={form.shift} onChange={setF('shift')}>{Object.entries(SHIFTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Produto" required><select value={form.product} onChange={setF('product')}>{Object.entries(PRODUCTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Quantidade produzida" required error={errors.quantity}><input className="qty-input" type="number" min="1" step="1" inputMode="numeric" value={form.quantity} onChange={setF('quantity')} placeholder="0" /></Field>
            <Field label="Observações" className="span-all"><input type="text" value={form.notes} onChange={setF('notes')} /></Field>
          </div>
          <div className="form-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Salvando…' : 'Registrar produção'}</button></div>
        </form>
      )}

      <div className="card">
        <div className="card-title">
          <h2>Consulta de produção</h2>
          <div className="row">
            <PeriodPicker value={period} custom={custom} onChange={(p, c) => { setPeriod(p); setCustom(c); }} />
            <select value={fProduct} onChange={(e) => setFProduct(e.target.value)} aria-label="Produto" style={{ width: 'auto' }}>
              <option value="">Todos os produtos</option>
              {Object.entries(PRODUCTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <select value={fShift} onChange={(e) => setFShift(e.target.value)} aria-label="Turno" style={{ width: 'auto' }}>
              <option value="">Todos os turnos</option>
              {Object.entries(SHIFTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
        </div>
        {list.error && <div className="notice notice-error">{list.error}</div>}

        <div className="grid grid-stats" style={{ marginBottom: 14 }}>
          <StatCard label="Total G20 no filtro" value={fmtInt(sum(rows, (r) => r.product === 'G20'))} icon="factory" tone="blue" />
          <StatCard label="Total mini potes no filtro" value={fmtInt(sum(rows, (r) => r.product === 'MINI5'))} icon="factory" tone="blue" />
        </div>

        <h3 style={{ margin: '4px 0 8px' }}>Produção por turno</h3>
        <div className="table-wrap" style={{ marginBottom: 16 }}>
          <table>
            <thead><tr><th>Turno</th><th className="num">G20</th><th className="num">Mini pote</th></tr></thead>
            <tbody>{byShift.map((b) => <tr key={b.shift}><td>{SHIFTS[b.shift]}</td><td className="num">{fmtInt(b.g20)}</td><td className="num">{fmtInt(b.mini)}</td></tr>)}</tbody>
          </table>
        </div>

        <h3 style={{ margin: '4px 0 8px' }}>Lançamentos</h3>
        {rows.length === 0 ? <p className="muted">{list.loading ? 'Carregando…' : 'Nenhum lançamento no período.'}</p> : (
          <div className="table-wrap" style={{ maxHeight: 480 }}>
            <table>
              <thead><tr><th>Data</th><th>Turno</th><th>Produto</th><th className="num">Quantidade</th><th>Observações</th><th>Lançado por</th><th>Lançado em</th>{write && <th />}</tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.production_date)}</td><td>{SHIFTS[r.shift]}</td><td>{PRODUCT_SHORT[r.product]}</td>
                    <td className="num"><strong>{fmtInt(r.quantity)}</strong></td>
                    <td>{r.notes || '—'}</td><td>{names[r.created_by] || '—'}</td><td>{fmtDateTime(r.created_at)}</td>
                    {write && <td><button className="btn btn-ghost btn-sm" onClick={() => setEditing(r)}>Corrigir</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-title"><h2>Comparativo produção × expedição</h2><span className="muted">Valores independentes — não são somados</span></div>
        {daily.data && (
          <div className="table-wrap" style={{ maxHeight: 420 }}>
            <table>
              <thead><tr><th>Dia</th><th className="num">G20 produzido</th><th className="num">G20 expedido</th><th className="num">Diferença G20</th><th className="num">Mini produzido</th><th className="num">Mini expedido</th><th className="num">Diferença Mini</th></tr></thead>
              <tbody>
                {[...daily.data].reverse().map((d) => (
                  <tr key={d.day}>
                    <td>{fmtDate(d.day)}</td>
                    <td className="num">{fmtInt(d.produced_g20)}</td><td className="num">{fmtInt(d.shipped_g20)}</td><td className="num">{fmtInt(d.produced_g20 - d.shipped_g20)}</td>
                    <td className="num">{fmtInt(d.produced_mini)}</td><td className="num">{fmtInt(d.shipped_mini)}</td><td className="num">{fmtInt(d.produced_mini - d.shipped_mini)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  {['produced_g20', 'shipped_g20'].map((k) => <td key={k} className="num">{fmtInt(daily.data.reduce((a, d) => a + Number(d[k]), 0))}</td>)}
                  <td className="num">{fmtInt(daily.data.reduce((a, d) => a + Number(d.produced_g20) - Number(d.shipped_g20), 0))}</td>
                  {['produced_mini', 'shipped_mini'].map((k) => <td key={k} className="num">{fmtInt(daily.data.reduce((a, d) => a + Number(d[k]), 0))}</td>)}
                  <td className="num">{fmtInt(daily.data.reduce((a, d) => a + Number(d.produced_mini) - Number(d.shipped_mini), 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {editing && <CorrectionModal record={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refreshAll(); }} />}
    </div>
  );
}
