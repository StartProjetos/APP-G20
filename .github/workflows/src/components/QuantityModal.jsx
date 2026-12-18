import { useState } from 'react';
import Modal from './Modal.jsx';
import { PRODUCT_SHORT } from '../utils/constants.js';
import { fmtInt, fmtPlate } from '../utils/format.js';
import { toInt } from '../utils/validators.js';

const CONFIG = {
  finish: { title: 'Finalizar carregamento', field: 'loaded', label: 'Quantidade carregada', confirm: 'Finalizar carregamento', note: 'Informe o que foi efetivamente carregado no veículo.' },
  confirm: { title: 'Conferência das quantidades', field: 'loaded', label: 'Quantidade conferida (carregada)', confirm: 'Confirmar conferência', note: 'Confira fisicamente as quantidades. Ajuste se houver diferença.' },
  release: { title: 'Liberar saída do veículo', field: 'shipped', label: 'Quantidade expedida', confirm: 'Liberar saída', note: 'Informe o que está efetivamente saindo (não pode exceder a quantidade carregada).' },
};

// Modal de duas etapas: preencher quantidades → revisar e confirmar
export default function QuantityModal({ mode, op, items, onCancel, onSubmit }) {
  const cfg = CONFIG[mode];
  const byProduct = (p) => items.find((i) => i.product === p) || { qty_planned: 0, qty_loaded: 0, qty_shipped: 0 };
  const initialQty = (p) => {
    const i = byProduct(p);
    if (mode === 'finish') return i.qty_loaded > 0 ? i.qty_loaded : i.qty_planned;
    if (mode === 'confirm') return i.qty_loaded;
    return i.qty_shipped > 0 ? i.qty_shipped : i.qty_loaded;
  };
  const [vals, setVals] = useState({ G20: String(initialQty('G20')), MINI5: String(initialQty('MINI5')) });
  const [step, setStep] = useState('edit');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const parsed = { G20: toInt(vals.G20), MINI5: toInt(vals.MINI5) };

  const review = () => {
    setError('');
    for (const p of ['G20', 'MINI5']) {
      if (Number.isNaN(parsed[p]) || parsed[p] < 0) { setError(`Quantidade inválida para ${PRODUCT_SHORT[p]}.`); return; }
      if (mode === 'release' && parsed[p] > byProduct(p).qty_loaded) { setError(`${PRODUCT_SHORT[p]}: expedido (${parsed[p]}) maior que o carregado (${byProduct(p).qty_loaded}).`); return; }
    }
    if (parsed.G20 + parsed.MINI5 <= 0) { setError('Informe a quantidade de ao menos um produto.'); return; }
    setStep('review');
  };

  const submit = async () => {
    setBusy(true);
    try {
      await onSubmit(['G20', 'MINI5'].map((p) => ({ product: p, [cfg.field]: parsed[p] })));
    } catch (e) { setError(e.message); setStep('edit'); } finally { setBusy(false); }
  };

  return (
    <Modal
      title={`${cfg.title} — ${fmtPlate(op.truck_plate)}`}
      onClose={onCancel}
      locked={busy}
      footer={step === 'edit' ? (
        <>
          <button className="btn btn-ghost" onClick={onCancel}>Cancelar</button>
          <button className="btn btn-primary" onClick={review}>Revisar</button>
        </>
      ) : (
        <>
          <button className="btn btn-ghost" onClick={() => setStep('edit')} disabled={busy}>Voltar</button>
          <button className="btn btn-success" onClick={submit} disabled={busy}>{busy ? 'Registrando…' : cfg.confirm}</button>
        </>
      )}
    >
      <div className="stack">
        <p className="muted">{op.company_name} • Motorista: {op.driver_name}</p>
        {error && <div className="notice notice-error" role="alert"><span>{error}</span></div>}
        {step === 'edit' ? (
          <>
            <p>{cfg.note}</p>
            <div className="table-wrap">
              <table className="qty-table">
                <thead><tr><th>Produto</th><th className="num">Prevista</th>{mode === 'release' && <th className="num">Carregada</th>}<th className="num">{cfg.label}</th></tr></thead>
                <tbody>
                  {['G20', 'MINI5'].map((p) => (
                    <tr key={p}>
                      <td><strong>{PRODUCT_SHORT[p]}</strong></td>
                      <td className="num">{fmtInt(byProduct(p).qty_planned)}</td>
                      {mode === 'release' && <td className="num">{fmtInt(byProduct(p).qty_loaded)}</td>}
                      <td>
                        <input className="qty-input" type="number" inputMode="numeric" min="0" step="1" value={vals[p]}
                          onChange={(e) => setVals((v) => ({ ...v, [p]: e.target.value }))} aria-label={`${cfg.label} ${PRODUCT_SHORT[p]}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <div className="notice notice-warn"><span>Revise antes de confirmar. Após confirmar, alterações só poderão ser feitas por correção auditada.</span></div>
            <div className="table-wrap">
              <table>
                <tbody>
                  {['G20', 'MINI5'].map((p) => (
                    <tr key={p}><td><strong>{PRODUCT_SHORT[p]}</strong></td><td className="num"><strong>{fmtInt(parsed[p])}</strong></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
