import { serverTimestamp } from 'firebase/firestore';
import { updatePassword } from 'firebase/auth';
import { auth } from '../firebase.js';
import { col, ref, fetchDocs, guard, tsToIso, query, transaction, auditDoc, BusinessError } from './api.js';

export const listProfiles = () => guard(async () => {
  const rows = (await fetchDocs(query(col('profiles')))).map((p) => ({ ...p, created_at: tsToIso(p.created_at), updated_at: tsToIso(p.updated_at) }));
  return rows.sort((a, b) => String(a.full_name || a.email).localeCompare(String(b.full_name || b.email), 'pt-BR'));
});

export const updateAccess = (id, { role, active }) => transaction(async (tx) => {
  const r = ref('profiles', id);
  const s = await tx.get(r);
  if (!s.exists()) throw new BusinessError('Usuário não encontrado.');
  const cur = s.data();
  const au = auditDoc({
    table: 'profiles', recordId: id, recordRef: cur.full_name || cur.email, action: 'UPDATE',
    oldData: { role: cur.role, active: cur.active }, newData: { role, active }, serverTimestamp,
  });
  tx.update(r, { role, active, updated_at: serverTimestamp() });
  tx.set(au.ref, au.data);
});

export const updateOwnName = (id, full_name) => guard(async () => {
  await updateDoc(ref('profiles', id), { full_name, updated_at: serverTimestamp() });
});

export const changePassword = (password) => guard(async () => {
  if (!auth?.currentUser) throw new Error('Sessão expirada. Entre novamente.');
  await updatePassword(auth.currentUser, password);
});
