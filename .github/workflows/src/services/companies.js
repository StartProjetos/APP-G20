import { serverTimestamp } from 'firebase/firestore';
import { col, ref, fetchDocs, guard, tsToIso, BusinessError, query, transaction, auditDoc } from './api.js';
import { getActor } from './actor.js';
import { onlyDigits } from '../utils/validators.js';

const row = (c) => ({ ...c, created_at: tsToIso(c.created_at), updated_at: tsToIso(c.updated_at) });

export async function listCompanies({ onlyActive = false } = {}) {
  const rows = (await fetchDocs(query(col('companies')))).map(row);
  return rows
    .filter((c) => !onlyActive || c.active)
    .sort((a, b) => a.legal_name.localeCompare(b.legal_name, 'pt-BR'));
}

const clean = (c) => ({
  legal_name: c.legal_name.trim(),
  trade_name: c.trade_name?.trim() || null,
  cnpj: onlyDigits(c.cnpj) || null,
  phone: c.phone?.trim() || null,
  contact_person: c.contact_person?.trim() || null,
  notes: c.notes?.trim() || null,
  active: c.active !== false,
});

// Unicidade verificada no app (Firestore não tem índice único)
async function assertUnique(data, selfId) {
  const all = await listCompanies();
  const norm = (s) => s.trim().toLowerCase();
  if (all.some((x) => x.id !== selfId && norm(x.legal_name) === norm(data.legal_name))) throw new BusinessError('Já existe uma empresa com este nome/razão social.');
  if (data.cnpj && all.some((x) => x.id !== selfId && x.cnpj === data.cnpj)) throw new BusinessError('Já existe uma empresa cadastrada com este CNPJ.');
}

const AUD = ['legal_name', 'trade_name', 'cnpj', 'phone', 'contact_person', 'notes', 'active'];
const pick = (o) => Object.fromEntries(AUD.map((k) => [k, o?.[k] ?? null]));
const diff = (o, n) => {
  const a = {}; const b = {};
  AUD.forEach((k) => { if ((o?.[k] ?? null) !== (n?.[k] ?? null)) { a[k] = o?.[k] ?? null; b[k] = n?.[k] ?? null; } });
  return [a, b];
};

export const createCompany = async (c) => {
  const a = getActor();
  const data = clean(c);
  await guard(() => assertUnique(data, null));
  const id = crypto.randomUUID();
  await transaction(async (tx) => {
    const au = auditDoc({ table: 'companies', recordId: id, recordRef: data.legal_name, action: 'INSERT', newData: pick(data), serverTimestamp });
    tx.set(ref('companies', id), { ...data, created_by: a.uid, created_at: serverTimestamp(), updated_at: serverTimestamp() });
    tx.set(au.ref, au.data);
  });
  return { id, ...data };
};

async function change(id, build) {
  await transaction(async (tx) => {
    const r = ref('companies', id);
    const s = await tx.get(r);
    if (!s.exists()) throw new BusinessError('Empresa não encontrada.');
    const data = build(s.data());
    const [o, n] = diff(s.data(), data);
    if (!Object.keys(n).length) return;
    const au = auditDoc({ table: 'companies', recordId: id, recordRef: data.legal_name, action: 'UPDATE', oldData: o, newData: n, serverTimestamp });
    tx.update(r, { ...data, updated_at: serverTimestamp() });
    tx.set(au.ref, au.data);
  });
}

export const updateCompany = async (id, c) => {
  const data = clean(c);
  await guard(() => assertUnique(data, id));
  await change(id, () => data);
  return { id, ...data };
};

export const setCompanyActive = async (id, active) => {
  await change(id, (cur) => ({ ...pick(cur), active }));
  return { id, active };
};
