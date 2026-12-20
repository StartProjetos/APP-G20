import { AUDIT_ACTIONS, AUDIT_IGNORED_FIELDS, AUDIT_TABLES, FIELD_LABELS, PRODUCT_SHORT, ROLES, SHIFTS, STATUS } from '../utils/constants.js';
import { fmtDate, fmtDateTime } from '../utils/format.js';

const PURGE_LABELS = { operations: 'Operações', production_records: 'Produção', stock_counts: 'Contagens de estoque' };
const TS_FIELDS = ['arrived_at', 'queued_at', 'loading_started_at', 'loading_finished_at', 'checked_at', 'released_at'];

export function fieldValue(key, v) {
  if (v === null || v === undefined || v === '') return '—';
  if (TS_FIELDS.includes(key)) return /^\d{4}-\d{2}-\d{2}T/.test(String(v)) ? fmtDateTime(v) : String(v);
  if (key === 'op_date' || key === 'production_date') return fmtDate(v);
  if (key === 'status') return STATUS[v]?.label || v;
  if (key === 'product') return PRODUCT_SHORT[v] || v;
  if (key === 'shift') return SHIFTS[v] || v;
  if (key === 'role') return ROLES[v] || v;
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  return String(v);
}

export function changedFields(entry) {
  if (!entry.old_data || !entry.new_data) return [];
  return Object.keys(entry.new_data)
    .filter((k) => !AUDIT_IGNORED_FIELDS.includes(k))
    .filter((k) => JSON.stringify(entry.old_data[k]) !== JSON.stringify(entry.new_data[k]))
    .map((k) => ({ key: k, label: FIELD_LABELS[k] || k, from: fieldValue(k, entry.old_data[k]), to: fieldValue(k, entry.new_data[k]) }));
}

export default function AuditDiff({ entry, compact = false }) {
  const changes = changedFields(entry);
  const tone = entry.action === 'CORRECTION' ? 'orange' : entry.action === 'WORKFLOW' ? 'blue' : entry.action === 'INSERT' ? 'green' : 'gray';
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="row" style={{ marginBottom: 6 }}>
        <span className={`badge badge-${tone}`}>{AUDIT_ACTIONS[entry.action] || entry.action}</span>
        {!compact && <strong>{AUDIT_TABLES[entry.table_name] || entry.table_name}</strong>}
        {!compact && entry.record_ref && <span className="muted">{entry.record_ref}</span>}
        {compact && entry.record_ref && entry.table_name === 'operation_items' && <span className="muted">{entry.record_ref}</span>}
        <span className="spacer" />
        <span className="muted">{fmtDateTime(entry.created_at)} — {entry.user_name || 'sistema'}</span>
      </div>
      {entry.reason && <p style={{ marginBottom: 6 }}><strong>Motivo:</strong> {entry.reason}</p>}
      {changes.length > 0 && (
        <div className="diff">
          {changes.map((c) => (
            <div key={c.key}><strong>{c.label}:</strong> <span className="old">{c.from}</span> → <span className="new">{c.to}</span></div>
          ))}
        </div>
      )}
      {entry.action === 'PURGE' && entry.new_data && (
        <div className="diff">
          {Object.entries(entry.new_data).map(([k, n]) => <div key={k}><strong>{PURGE_LABELS[k] || k}:</strong> {String(n)} registro(s) excluído(s)</div>)}
        </div>
      )}
      {entry.action === 'INSERT' && !compact && <p className="muted">Registro criado.</p>}
    </div>
  );
}
