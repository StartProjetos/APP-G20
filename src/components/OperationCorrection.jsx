import { useEffect, useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import Field from './Field.jsx';
import { useToast } from './Toast.jsx';
import { listCompanies } from '../services/companies.js';
import { correctOperation } from '../services/operations.js';
import { friendlyError } from '../utils/errors.js';
import { isoToLocalInput, localInputToIso } from '../utils/format.js';
import { normalizePlate, toInt } from '../utils/validators.js';
import { PRODUCT_SHORT, STATUS, VEHICLE_TYPES } from '../utils/constants.js';

const TS = [
  ['arrived_at', 'Entrada na empresa'],
  ['queued_at', 'Entrada na fila'],
  ['loading_started_at', 'Início do carregamento'],
  ['loading_finished_at', 'Fim do carregamento'],
  ['checked_at', 'Conferência'],
  ['released_at', 'Liberação/saída'],
];

export default function OperationCorrection({ op, items, onClose, onSaved }) {
  const toast = useToast();
  const [companies, setCompanies] = useState([]);
  const initial = useMemo(() => {
    const it = (p) => items.find((i) => i.product === p) || {};
    return {
      op_date: op.op_date, company_id: op.company_id, driver_name: op.driver_name, driver_document: op.driver_document || '',
      driver_phone: op.driver_phone || '', truck_plate: op.truck_plate, trailer_plate: op.trailer_plate || '',
      vehicle_type: op.vehicle_type || '', notes: op.notes || '', status: op.status,
      ...Object.fromEntries(TS.map(([k]) => [k, isoToLocalInput(op[k])])),
      planned_G20: String(it('G20').qty_planned ?? 0), loaded_G20: String(it('G20').qty_loaded ?? 0), shipped_G20: String(it('G20').qty_shipped ?? 0),
      planned_MINI5: String(it('MINI5').qty_planned ?? 0), loaded_MINI5: String(it('MINI5').qty_loaded ?? 0), shipped_MINI5: String(it('MINI5').qty_shipped ?? 0),
    };
  }, [op, items]);
  const [f, setF] = useState(initial);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { listCompanies().then(setCompanies).catch(() => {}); }, []);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const visibleCompanies = companies.filter((c) => c.active || c.id === op.company_id);

  const submit = async () => {
    setError('');
    const header = {};
    for (const k of ['op_date', 'company_id', 'driver_name', 'driver_document', 'driver_phone', 'vehicle_type', 'notes', 'status']) {
      if (f[k] !== initial[k]) header[k] = f[k];
    }
    if (f.truck_plate !== initial.truck_plate) header.truck_plate = normalizePlate(f.truck_plate);
    if (f.trailer_plate !== initial.trailer_plate) header.trailer_plate = normalizePlate(f.trailer_plate);
    for (const [k] of TS) {
      if (f[k] !== initial[k]) {
        if (!f[k] && k === 'arrived_at') { setError('A data/hora de entrada não pode ficar vazia.'); return; }
        header[k] = f[k] ? localInputToIso(f[k]) : null;
      }
    }
    const itemsPayload = [];
    for (const p of ['G20', 'MINI5']) {
      const row = { product: p };
      for (const [field, key] of [['planned', 'qty_planned'], ['loaded', 'qty_loaded'], ['shipped', 'qty_shipped']]) {
        const k = `${field}_${p}`;
        if (f[k] !== initial[k]) {
          const n = toInt(f[k]);
          if (Number.isNaN(n) || n < 0) { setError(`Quantidade inválida (${PRODUCT_SHORT[p]}).`); return; }
          row[key] = n;
        }
      }
      if (Object.keys(row).length > 1) itemsPayload.push(row);
    }
    if (!Object.keys(header).length && !itemsPayload.length) { setError('Nenhuma alteração foi feita.'); return; }
    if (reason.trim().length < 5) { setError('Informe o motivo da correção (mínimo de 5 caracteres).'); return; }
    if (header.driver_name !== undefined && header.driver_name.trim().length < 3) { setError('Nome do motorista inválido.'); return; }
    if (header.truck_plate !== undefined && header.truck_plate.length !== 7) { setError('Placa do caminhão deve ter 7 caracteres.'); return; }
    if (header.trailer_plate && header.trailer_plate.length !== 7) { setError('Placa da carreta deve ter 7 caracteres.'); return; }

    setBusy(true);
    try {
      await correctOperation(op.id, header, itemsPayload, reason.trim());
      toast.success('Correção registrada e auditada.');
      onSaved();
    } catch (e) { setError(friendlyError(e.original || e)); } finally { setBusy(false); }
  };

  return (
    <Modal
      wide
      locked={busy}
      title={`Corrigir OP-${String(op.op_number).padStart(6, '0')}`}
      onClose={onClose}
      footer={(
        <>
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Salvando…' : 'Salvar correção'}</button>
        </>
      )}
    >
      <div className="stack">
        <div className="notice notice-warn"><span>Toda correção fica registrada na auditoria com o valor anterior, o novo valor, seu usuário e o motivo.</span></div>
        {error && <div className="notice notice-error" role="alert"><span>{error}</span></div>}

        <div className="form-grid">
          <Field label="Data da operação"><input type="date" value={f.op_date} onChange={set('op_date')} /></Field>
          <Field label="Empresa / distribuidor">
            <select value={f.company_id} onChange={set('company_id')}>
              {visibleCompanies.map((c) => <option key={c.id} value={c.id}>{c.trade_name || c.legal_name}{c.active ? '' : ' (inativa)'}</option>)}
            </select>
          </Field>
          <Field label="Status">
            <select value={f.status} onChange={set('status')}>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
          <Field label="Motorista"><input type="text" value={f.driver_name} onChange={set('driver_name')} /></Field>
          <Field label="CPF / identificação"><input type="text" value={f.driver_document} onChange={set('driver_document')} /></Field>
          <Field label="Telefone"><input type="tel" value={f.driver_phone} onChange={set('driver_phone')} /></Field>
          <Field label="Placa do caminhão"><input type="text" value={f.truck_plate} onChange={(e) => setF((s) => ({ ...s, truck_plate: normalizePlate(e.target.value).slice(0, 7) }))} /></Field>
          <Field label="Placa da carreta/reboque"><input type="text" value={f.trailer_plate} onChange={(e) => setF((s) => ({ ...s, trailer_plate: normalizePlate(e.target.value).slice(0, 7) }))} /></Field>
          <Field label="Tipo de veículo">
            <select value={f.vehicle_type} onChange={set('vehicle_type')}>
              <option value="">—</option>
              {[...new Set([...VEHICLE_TYPES, f.vehicle_type].filter(Boolean))].map((v) => <option key={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Observações" className="span-all"><textarea value={f.notes} onChange={set('notes')} /></Field>
        </div>

        <h3>Horários das etapas</h3>
        <div className="form-grid">
          {TS.map(([k, label]) => <Field key={k} label={label}><input type="datetime-local" value={f[k]} onChange={set(k)} /></Field>)}
        </div>

        <h3>Quantidades</h3>
        <div className="table-wrap">
          <table className="qty-table">
            <thead><tr><th>Produto</th><th className="num">Prevista</th><th className="num">Carregada</th><th className="num">Expedida</th></tr></thead>
            <tbody>
              {['G20', 'MINI5'].map((p) => (
                <tr key={p}>
                  <td><strong>{PRODUCT_SHORT[p]}</strong></td>
                  {['planned', 'loaded', 'shipped'].map((fld) => (
                    <td key={fld}><input type="number" min="0" step="1" inputMode="numeric" value={f[`${fld}_${p}`]} onChange={set(`${fld}_${p}`)} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Field label="Motivo da correção" required hint="Obrigatório. Explique o que estava errado e por que está sendo corrigido.">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: Quantidade carregada digitada incorretamente; conferido novamente na saída." />
        </Field>
      </div>
    </Modal>
  );
}
