import { serverTimestamp, where } from 'firebase/firestore';
import { col, ref, query, fetchDocs, transaction, auditDoc, tsToIso, BusinessError } from './api.js';
import { getActor } from './actor.js';
import { SHIFTS, PRODUCTS } from '../utils/constants.js';

const row = (d) => ({ ...d, created_at: tsToIso(d.created_at), updated_at: tsToIso(d.updated_at) });
const label = (r) => `${r.production_date} • ${SHIFTS[r.shift] || r.shift} • ${PRODUCTS[r.product] || r.product}`;

// ID do documento = data_turno_produto → impede lançamento duplicado
export const prodId = (r) => `${r.production_date}_${r.shift}_${r.product}`;

export async function createProduction(rec) {
  const a = getActor();
  const id = prodId(rec);
  return transaction(async (tx) => {
    const r = ref('production_records', id);
    const s = await tx.get(r);
    if (s.exists()) throw new BusinessError('Já existe lançamento para esta data, turno e produto. Use "Corrigir" no lançamento existente.');
    const data = { production_date: rec.production_date, shift: rec.shift, product: rec.product, quantity: rec.quantity, notes: rec.notes || null, created_by: a.uid, created_at: serverTimestamp(), updated_at: serverTimestamp() };
    const au = auditDoc({ table: 'production_records', recordId: id, recordRef: label(rec), action: 'INSERT', newData: { quantity: rec.quantity, notes: rec.notes || null }, serverTimestamp });
    tx.set(r, { ...data, last_audit_id: au.ref.id });
    tx.set(au.ref, au.data);
    return { id, ...data };
  });
}

// Correção: apenas quantidade e observações (data/turno/produto compõem o ID do lançamento;
// para corrigir um deles, zere este lançamento e crie outro).
export const correctProduction = (id, rec, reason) => transaction(async (tx) => {
  if (!reason || reason.trim().length < 5) throw new BusinessError('Informe o motivo da correção (mínimo de 5 caracteres).');
  const r = ref('production_records', id);
  const s = await tx.get(r);
  if (!s.exists()) throw new BusinessError('Lançamento não encontrado.');
  const cur = s.data();
  const notes = rec.notes || null;
  if (cur.quantity === rec.quantity && (cur.notes || null) === notes) throw new BusinessError('Nenhuma alteração foi feita.');
  const au = auditDoc({
    table: 'production_records', recordId: id, recordRef: label(cur), action: 'CORRECTION',
    oldData: { quantity: cur.quantity, notes: cur.notes || null }, newData: { quantity: rec.quantity, notes }, reason: reason.trim(), serverTimestamp,
  });
  tx.update(r, { quantity: rec.quantity, notes, last_audit_id: au.ref.id, updated_at: serverTimestamp() });
  tx.set(au.ref, au.data);
});

export async function listProduction({ start, end, product, shift } = {}) {
  const c = [];
  if (start) c.push(where('production_date', '>=', start));
  if (end) c.push(where('production_date', '<=', end));
  let rows = (await fetchDocs(query(col('production_records'), ...c))).map(row);
  if (product) rows = rows.filter((r) => r.product === product);
  if (shift) rows = rows.filter((r) => r.shift === shift);
  return rows.sort((a, b) => b.production_date.localeCompare(a.production_date) || String(b.created_at).localeCompare(String(a.created_at)));
}
