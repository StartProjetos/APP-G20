import { useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { canWrite } from '../auth/permissions.js';
import { useLoader } from '../hooks/usePolling.js';
import { createStockCount, getStock } from '../services/stock.js';
import { fmtDate, fmtInt, todayYmd } from '../utils/format.js';
import { toInt } from '../utils/validators.js';
import Field from './Field.jsx';
import Icon from './Icon.jsx';
import Modal from './Modal.jsx';
import StatCard from './StatCard.jsx';
import { useToast } from './Toast.jsx';

function CountModal({ onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ count_date: todayYmd(), g20: '', mini: '', notes: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const save = async () => {
    const g20 = toInt(f.g20); const mini = toInt(f.mini);
    if (!f.count_date || f.count_date > todayYmd()) { setError('Informe a data da contagem (não pode ser futura).'); return; }
    if ([g20, mini].some((n) => Number.isNaN(n) || n < 0)) { setError('Informe as duas quantidades (zero ou mais).'); return; }
    setBusy(true);
    try {
      await createStockCount({ count_date: f.count_date, g20, mini, notes: f.notes });
      toast.success('Contagem de estoque registrada.');
      onSaved();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal title="Registrar contagem física do estoque" onClose={onClose} locked={busy}
      footer={<><button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Salvando…' : 'Registrar contagem'}</button></>}>
      <div className="stack">
        {error && <div className="notice notice-error" role="alert"><span>{error}</span></div>}
        <div className="notice notice-info"><span>
          Informe o que existe <strong>fisicamente</strong> em estoque no <strong>início do dia</strong> da data escolhida.
          O sistema soma a produção e subtrai a expedição a partir dessa data. A contagem não pode ser alterada depois (fica na auditoria);
          para corrigir, registre uma nova contagem.
        </span></div>
        <div className="form-grid">
          <Field label="Data da contagem" required><input type="date" value={f.count_date} max={todayYmd()} onChange={set('count_date')} /></Field>
          <span />
          <Field label="Garrafões G20 em estoque" required><input className="qty-input" type="number" min="0" step="1" inputMode="numeric" value={f.g20} onChange={set('g20')} placeholder="0" /></Field>
          <Field label="Mini potes 5 L em estoque" required><input className="qty-input" type="number" min="0" step="1" inputMode="numeric" value={f.mini} onChange={set('mini')} placeholder="0" /></Field>
          <Field label="Observações" className="span-all"><input type="text" value={f.notes} onChange={set('notes')} placeholder="Ex.: Estoque inicial / inventário mensal" /></Field>
        </div>
      </div>
    </Modal>
  );
}

// Estoque atual (G20 e Mini pote). `refreshKey` recarrega após novos lançamentos.
export default function StockPanel({ refreshKey = 0, title = 'Estoque atual' }) {
  const { role } = useAuth();
  const write = canWrite(role);
  const [counting, setCounting] = useState(false);
  const { data: s, error, reload } = useLoader(getStock, [refreshKey], 30000);

  const hint = (negative) => {
    if (!s) return '';
    if (negative) return 'Estoque negativo: registre uma contagem física';
    return s.hasBase ? `Base: contagem de ${fmtDate(s.base.count_date)}` : 'Sem contagem inicial (todo o histórico)';
  };

  return (
    <div style={{ marginBottom: 16 }}>
      <div className="section-label">{title}</div>
      {error && <div className="notice notice-error">{error}</div>}
      {s && (
        <>
          <div className="grid grid-stats">
            <StatCard label="G20 em estoque" value={fmtInt(s.stock_g20)} hint={hint(s.stock_g20 < 0)} icon="factory" tone={s.stock_g20 < 0 ? 'red' : s.hasBase ? 'green' : 'yellow'} />
            <StatCard label="Mini potes em estoque" value={fmtInt(s.stock_mini)} hint={hint(s.stock_mini < 0)} icon="factory" tone={s.stock_mini < 0 ? 'red' : s.hasBase ? 'green' : 'yellow'} />
            {write && (
              <div className="stat stat-gray" style={{ alignItems: 'center' }}>
                <button className="btn btn-ghost" onClick={() => setCounting(true)}><Icon name="plus" /> Registrar contagem</button>
              </div>
            )}
          </div>
          <p className="legend-note">
            Estoque = {s.hasBase ? `contagem de ${fmtDate(s.base.count_date)} (G20 ${fmtInt(s.base.g20)} • Mini ${fmtInt(s.base.mini)})` : 'nenhuma contagem registrada'}
            {' '}+ produção − expedição desde então (G20: +{fmtInt(s.produced_g20)} −{fmtInt(s.shipped_g20)} • Mini: +{fmtInt(s.produced_mini)} −{fmtInt(s.shipped_mini)}).
            {!s.hasBase && ' Registre a contagem física inicial para o saldo refletir o estoque real.'}
          </p>
        </>
      )}
      {counting && <CountModal onClose={() => setCounting(false)} onSaved={() => { setCounting(false); reload(true); }} />}
    </div>
  );
}
