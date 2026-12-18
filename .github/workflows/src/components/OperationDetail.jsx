import { useState } from 'react';
import Modal from './Modal.jsx';
import StatusBadge from './StatusBadge.jsx';
import OperationCorrection from './OperationCorrection.jsx';
import AuditDiff from './AuditDiff.jsx';
import { useAuth } from '../auth/AuthContext.jsx';
import { canWrite } from '../auth/permissions.js';
import { useLoader } from '../hooks/usePolling.js';
import { useProfileNames } from '../hooks/useProfiles.js';
import { getOperation, getOperationAudit } from '../services/operations.js';
import { fmtCnpj, fmtDate, fmtDateTime, fmtInt, fmtMinutes, fmtPlate } from '../utils/format.js';
import { PRODUCT_SHORT } from '../utils/constants.js';

const STAGES = [
  ['arrived_at', 'arrived_by', 'Entrada do veículo na empresa'],
  ['queued_at', 'queued_by', 'Entrada na fila de carregamento'],
  ['loading_started_at', 'loading_started_by', 'Início do carregamento'],
  ['loading_finished_at', 'loading_finished_by', 'Finalização do carregamento'],
  ['checked_at', 'checked_by', 'Conferência das quantidades'],
  ['released_at', 'released_by', 'Liberação e saída do veículo'],
];

export default function OperationDetail({ operationId, onClose, onChanged }) {
  const { role } = useAuth();
  const names = useProfileNames();
  const [correcting, setCorrecting] = useState(false);
  const [tab, setTab] = useState('dados');
  const { data, error, loading, reload } = useLoader(async () => {
    const { op, items } = await getOperation(operationId);
    const audit = await getOperationAudit(op.id);
    return { op, items, audit };
  }, [operationId]);

  const op = data?.op;
  const items = data?.items || [];
  const byProduct = (p) => items.find((i) => i.product === p) || { qty_planned: 0, qty_loaded: 0, qty_shipped: 0 };
  const corrections = (data?.audit || []).filter((a) => a.action === 'CORRECTION');

  return (
    <>
      <Modal
        wide
        title={op ? `Operação OP-${String(op.op_number).padStart(6, '0')}` : 'Operação'}
        onClose={onClose}
        footer={(
          <>
            {canWrite(role) && op && <button className="btn btn-ghost" onClick={() => setCorrecting(true)}>Corrigir lançamento</button>}
            <button className="btn btn-primary" onClick={onClose}>Fechar</button>
          </>
        )}
      >
        {loading && !data && <div className="center" style={{ padding: 30 }}><div className="spinner" style={{ margin: '0 auto' }} /></div>}
        {error && <div className="notice notice-error">{error}</div>}
        {op && (
          <div className="stack">
            <div className="row">
              <StatusBadge status={op.status} />
              <span className="muted">Data da operação: {fmtDate(op.op_date)}</span>
              {corrections.length > 0 && <span className="badge badge-orange">{corrections.length} correção(ões)</span>}
            </div>

            <div className="tabs">
              <button className={`tab ${tab === 'dados' ? 'active' : ''}`} onClick={() => setTab('dados')}>Dados e quantidades</button>
              <button className={`tab ${tab === 'etapas' ? 'active' : ''}`} onClick={() => setTab('etapas')}>Etapas e horários</button>
              <button className={`tab ${tab === 'hist' ? 'active' : ''}`} onClick={() => setTab('hist')}>Histórico de alterações ({data.audit.length})</button>
            </div>

            {tab === 'dados' && (
              <>
                <dl className="kv">
                  <div><dt>Empresa / distribuidor</dt><dd>{op.company_name}{op.company_cnpj ? ` — ${fmtCnpj(op.company_cnpj)}` : ''}</dd></div>
                  <div><dt>Motorista</dt><dd>{op.driver_name}</dd></div>
                  <div><dt>CPF / identificação</dt><dd>{op.driver_document || '—'}</dd></div>
                  <div><dt>Telefone</dt><dd>{op.driver_phone || '—'}</dd></div>
                  <div><dt>Placa do caminhão</dt><dd>{fmtPlate(op.truck_plate)}</dd></div>
                  <div><dt>Placa da carreta/reboque</dt><dd>{fmtPlate(op.trailer_plate)}</dd></div>
                  <div><dt>Tipo de veículo</dt><dd>{op.vehicle_type || '—'}</dd></div>
                  <div><dt>Observações</dt><dd>{op.notes || '—'}</dd></div>
                </dl>
                <div className="table-wrap">
                  <table className="qty-table">
                    <thead><tr><th>Produto</th><th className="num">Prevista</th><th className="num">Carregada</th><th className="num">Expedida</th></tr></thead>
                    <tbody>
                      {['G20', 'MINI5'].map((p) => {
                        const i = byProduct(p);
                        return (
                          <tr key={p}>
                            <td><strong>{PRODUCT_SHORT[p]}</strong></td>
                            <td className="num">{fmtInt(i.qty_planned)}</td>
                            <td className="num">{fmtInt(i.qty_loaded)}</td>
                            <td className="num">{fmtInt(i.qty_shipped)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="kv">
                  <div><dt>Tempo de espera</dt><dd>{fmtMinutes(op.wait_minutes)}</dd></div>
                  <div><dt>Tempo de carregamento</dt><dd>{fmtMinutes(op.loading_minutes)}</dd></div>
                  <div><dt>Tempo total</dt><dd>{fmtMinutes(op.total_minutes)}</dd></div>
                </div>
              </>
            )}

            {tab === 'etapas' && (
              <ul className="timeline">
                {STAGES.map(([at, by, label]) => (
                  <li key={at} className={op[at] ? 'done' : ''}>
                    <span className="dot" />
                    <div>
                      <strong>{label}</strong>
                      <span className="muted">{op[at] ? `${fmtDateTime(op[at])} — ${names[op[by]] || 'usuário'}` : 'Pendente'}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {tab === 'hist' && (
              data.audit.length === 0
                ? <p className="muted">Nenhum registro de auditoria.</p>
                : (
                  <div className="stack">
                    {data.audit.map((a) => <AuditDiff key={a.id} entry={a} compact />)}
                  </div>
                )
            )}
          </div>
        )}
      </Modal>
      {correcting && op && (
        <OperationCorrection
          op={op}
          items={items}
          onClose={() => setCorrecting(false)}
          onSaved={() => { setCorrecting(false); reload(true); onChanged?.(); }}
        />
      )}
    </>
  );
}
