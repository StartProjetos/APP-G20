import { Timestamp, where, orderBy } from 'firebase/firestore';
import { col, fetchDocs, query, tsToIso, ymdToTs } from './api.js';

export const auditRow = (a) => ({ ...a, created_at: tsToIso(a.created_at) });

export async function listAudit({ start, end, table, action, user } = {}) {
  const c = [];
  if (start) c.push(where('created_at', '>=', ymdToTs(start)));
  if (end) c.push(where('created_at', '<=', ymdToTs(end, true)));
  c.push(orderBy('created_at', 'desc'));
  let rows = (await fetchDocs(query(col('audit_logs'), ...c))).map(auditRow);
  if (table) rows = rows.filter((r) => r.table_name === table);
  if (action) rows = rows.filter((r) => r.action === action);
  if (user) rows = rows.filter((r) => (r.user_name || '').toLowerCase().includes(user.trim().toLowerCase()));
  return rows.slice(0, 5000);
}
export { Timestamp };
