import { Timestamp, collection, doc, getDocs, query, runTransaction as fsTransaction } from 'firebase/firestore';
import { db } from '../firebase.js';
import { friendlyError } from '../utils/errors.js';
import { getActor } from './actor.js';

export { db };

// Executa e converte qualquer erro (Firebase ou nosso) em Error com mensagem amigável
export async function guard(fn) {
  try { return await fn(); } catch (err) {
    if (err?.isFriendly) throw err;
    const e = new Error(friendlyError(err));
    e.isFriendly = true;
    e.code = err?.code;
    e.original = err;
    throw e;
  }
}

// Erro de regra de negócio já em português
export class BusinessError extends Error {
  constructor(msg) { super(msg); this.isFriendly = true; }
}

export const tsToIso = (v) => (v?.toDate ? v.toDate().toISOString() : v ?? null);
export const isoToTs = (iso) => (iso ? Timestamp.fromDate(new Date(iso)) : null);
export const ymdToTs = (ymd, endOfDay = false) => Timestamp.fromDate(new Date(`${ymd}T${endOfDay ? '23:59:59.999' : '00:00:00'}-03:00`));
export const col = (name) => collection(db, name);
export const ref = (name, id) => doc(db, name, id);
export const newDocRef = (name) => doc(collection(db, name));

// Todas as gravações passam por transação: falham (em vez de ficar "pendentes") se estiver offline.
export const transaction = (fn) => guard(() => fsTransaction(db, fn, { maxAttempts: 3 }));

export async function fetchDocs(q) {
  const snap = await guard(() => getDocs(q));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
export { query };

export const opRef = (n) => `OP-${String(n).padStart(6, '0')}`;

// Monta o registro de auditoria (gravado na MESMA transação da alteração)
export function auditDoc({ table, recordId, recordRef, action, oldData = null, newData = null, reason = null, serverTimestamp }) {
  const a = getActor();
  const r = newDocRef('audit_logs');
  return {
    ref: r,
    data: {
      table_name: table, record_id: recordId, record_ref: recordRef || null, action,
      user_id: a.uid, user_name: a.name || a.email || null,
      old_data: oldData, new_data: newData, reason: reason || null,
      created_at: serverTimestamp(),
    },
  };
}
