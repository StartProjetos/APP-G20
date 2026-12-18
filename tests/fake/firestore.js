import { store, authState, log } from './state.js';

export class Timestamp {
  constructor(ms) { this.ms = ms; }
  toDate() { return new Date(this.ms); }
  toMillis() { return this.ms; }
  static fromDate(d) { return new Timestamp(d.getTime()); }
  static now() { return new Timestamp(Date.now()); }
}
const SERVER = { __server: true };
export const serverTimestamp = () => SERVER;
export const getFirestore = () => ({});
export const collection = (_db, name) => ({ __col: name });
let seq = 0;
export function doc(a, name, id) {
  if (a.__col) { seq += 1; id = `auto${Date.now()}${seq}`; return { path: `${a.__col}/${id}`, id, col: a.__col }; }
  return { path: `${name}/${id}`, id, col: name };
}
export const where = (field, op, value) => ({ t: 'where', field, op, value });
export const orderBy = (field, dir = 'asc') => ({ t: 'order', field, dir });
export const query = (c, ...cons) => ({ ...c, cons });

const val = (v) => (v instanceof Timestamp ? v.ms : v);
const resolve = (d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === SERVER ? Timestamp.now() : v]));
const snap = (path, id) => ({ id, exists: () => store.has(path), data: () => (store.has(path) ? structuredCloneTs(store.get(path)) : undefined) });
const structuredCloneTs = (o) => ({ ...o });

function denied() { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; }
// Verificação mínima de perfil (NÃO substitui as regras reais do Firestore)
function checkWrite(path) {
  const u = authState.current;
  if (!u) throw denied();
  if (path.startsWith('profiles/') && path === `profiles/${u.uid}`) return;
  const p = store.get(`profiles/${u.uid}`);
  const mgr = ['supervisor_logistica', 'supervisor_comercial'].includes(p?.role) && (path.startsWith('companies/') || path.startsWith('audit_logs/'));
  if (!p || p.active !== true || (p.role !== 'conferente' && !mgr)) throw denied();
}

export async function getDoc(r) { return snap(r.path, r.id); }
export async function getDocs(q) {
  let list = [...store.entries()].filter(([k]) => k.startsWith(`${q.__col}/`)).map(([k, d]) => ({ id: k.split('/')[1], d }));
  for (const c of q.cons || []) {
    if (c.t !== 'where') continue;
    list = list.filter(({ d }) => {
      const x = val(d[c.field]); const y = c.value instanceof Timestamp ? c.value.ms : c.value;
      if (c.op === '==') return x === y;
      if (c.op === '>=') return x !== null && x !== undefined && x >= y;
      if (c.op === '<=') return x !== null && x !== undefined && x <= y;
      if (c.op === 'in') return y.includes(x);
      throw new Error(`op ${c.op}`);
    });
  }
  for (const c of [...(q.cons || [])].reverse()) {
    if (c.t === 'order') list.sort((a, b) => (val(a.d[c.field]) > val(b.d[c.field]) ? 1 : -1) * (c.dir === 'desc' ? -1 : 1));
  }
  return { docs: list.map(({ id, d }) => ({ id, data: () => ({ ...d }) })) };
}
export async function setDoc(r, data) { checkWrite(r.path); store.set(r.path, resolve(data)); log.push(['set', r.path]); }
export async function updateDoc(r, data) { checkWrite(r.path); store.set(r.path, { ...store.get(r.path), ...resolve(data) }); log.push(['update', r.path]); }

export async function runTransaction(_db, fn) {
  const writes = [];
  const tx = {
    get: async (r) => snap(r.path, r.id),
    set: (r, d) => { writes.push(['set', r, d]); },
    update: (r, d) => { writes.push(['update', r, d]); },
    delete: (r) => { writes.push(['delete', r]); },
  };
  const out = await fn(tx);
  // aplica tudo ou nada
  for (const [, r] of writes) checkWrite(r.path);
  for (const [t, r, d] of writes) {
    if (t === 'set') store.set(r.path, resolve(d));
    else if (t === 'update') {
      if (!store.has(r.path)) throw new Error('update em documento inexistente');
      store.set(r.path, { ...store.get(r.path), ...resolve(d) });
    } else store.delete(r.path);
    log.push([t, r.path]);
  }
  return out;
}
