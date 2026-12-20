import { serverTimestamp, writeBatch } from 'firebase/firestore';
import { col, db, ref, query, fetchDocs, guard, auditDoc, BusinessError } from './api.js';
import { getActor } from './actor.js';

// Dados lançados que a limpeza apaga. Empresas, usuários e a AUDITORIA são preservados
// (a limpeza em si fica registrada na auditoria).
const TARGETS = ['operations', 'production_records', 'stock_counts', 'active_plates', 'counters'];

export const purgeAllData = (reason) => guard(async () => {
  getActor();
  if (!reason || reason.trim().length < 5) throw new BusinessError('Informe o motivo da limpeza (mínimo de 5 caracteres).');
  const found = {};
  for (const t of TARGETS) found[t] = (await fetchDocs(query(col(t)))).map((d) => d.id);

  // 1) registra a limpeza na auditoria (antes de apagar, para nunca ficar sem rastro)
  const au = auditDoc({
    table: 'system', recordId: 'purge', recordRef: 'Limpeza de dados', action: 'PURGE',
    newData: { operations: found.operations.length, production_records: found.production_records.length, stock_counts: found.stock_counts.length },
    reason: reason.trim(), serverTimestamp,
  });
  const b0 = writeBatch(db);
  b0.set(au.ref, au.data);
  await b0.commit();

  // 2) exclui em lotes
  const refs = TARGETS.flatMap((t) => found[t].map((id) => ref(t, id)));
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
  return { operations: found.operations.length, production_records: found.production_records.length, stock_counts: found.stock_counts.length };
});
