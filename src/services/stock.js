import { serverTimestamp } from 'firebase/firestore';
import { col, ref, query, fetchDocs, transaction, auditDoc, tsToIso, BusinessError } from './api.js';
import { getActor } from './actor.js';
import { listProduction } from './production.js';
import { listShippedBetween } from './operations.js';
import { fmtDate } from '../utils/format.js';

const row = (d) => ({ ...d, created_at: tsToIso(d.created_at) });

// Contagens físicas (inventário). Imutáveis: para corrigir, registre uma nova contagem.
export async function listStockCounts() {
  const rows = (await fetchDocs(query(col('stock_counts')))).map(row);
  return rows.sort((a, b) => b.count_date.localeCompare(a.count_date) || String(b.created_at).localeCompare(String(a.created_at)));
}

export const createStockCount = ({ count_date, g20, mini, notes }) => {
  const a = getActor();
  if (!Number.isInteger(g20) || g20 < 0 || !Number.isInteger(mini) || mini < 0) throw new BusinessError('Quantidades inválidas.');
  const id = crypto.randomUUID();
  return transaction(async (tx) => {
    const data = { count_date, g20, mini, notes: notes?.trim() || null, created_by: a.uid, created_at: serverTimestamp() };
    const au = auditDoc({
      table: 'stock_counts', recordId: id, recordRef: `Contagem ${fmtDate(count_date)}`, action: 'INSERT',
      newData: { count_date, g20, mini, notes: data.notes }, serverTimestamp,
    });
    tx.set(ref('stock_counts', id), { ...data, last_audit_id: au.ref.id });
    tx.set(au.ref, au.data);
    return { id, ...data };
  });
};

// Estoque atual por produto = última contagem física (início do dia da contagem)
//                              + produção desde a data da contagem
//                              − expedição (veículos liberados) desde a data da contagem.
// Sem contagem: considera todo o histórico do sistema.
export async function getStock() {
  const counts = await listStockCounts();
  const base = counts[0] || null;
  const since = base?.count_date || null;
  const [prod, shipped] = await Promise.all([
    listProduction(since ? { start: since } : {}),
    listShippedBetween(since || '2000-01-01', '9999-12-31'),
  ]);
  const sum = (rows, f) => rows.reduce((s, r) => s + Number(f(r) || 0), 0);
  const produced_g20 = sum(prod.filter((r) => r.product === 'G20'), (r) => r.quantity);
  const produced_mini = sum(prod.filter((r) => r.product === 'MINI5'), (r) => r.quantity);
  const shipped_g20 = sum(shipped, (o) => o.shipped_g20);
  const shipped_mini = sum(shipped, (o) => o.shipped_mini);
  return {
    base, hasBase: Boolean(base),
    produced_g20, produced_mini, shipped_g20, shipped_mini,
    stock_g20: (base?.g20 || 0) + produced_g20 - shipped_g20,
    stock_mini: (base?.mini || 0) + produced_mini - shipped_mini,
  };
}
