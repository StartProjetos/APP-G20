// Testes das REGRAS DE SEGURANÇA do Firestore (firestore.rules) no emulador oficial do Firebase.
// Requer Java 11+ e:  npm i --no-save --legacy-peer-deps @firebase/rules-unit-testing firebase-tools
// Rodar:  npm run test:rules
import fs from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, collection, getDocs } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-gestao',
  firestore: { rules: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
});

let pass = 0; const fails = [];
async function t(name, fn) {
  try { await fn(); pass += 1; console.log('  ok   ', name); } catch (e) { fails.push(name); console.log('  FALHA', name, '\n        ', String(e.message).split('\n')[0]); }
}

async function seed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const p = (id, role, active) => setDoc(doc(db, 'profiles', id), { full_name: id, email: `${id}@x.com`, role, active, created_at: new Date(), updated_at: new Date() });
    await p('conf', 'conferente', true);
    await p('conf2', 'conferente', true);
    await p('supl', 'supervisor_logistica', true);
    await p('supi', 'supervisor_industrial', true);
    await p('inativo', 'conferente', false);
    await setDoc(doc(db, 'companies', 'c1'), { legal_name: 'Norte', trade_name: null, cnpj: null, active: true });
    await setDoc(doc(db, 'companies', 'c2'), { legal_name: 'Inativa', trade_name: null, cnpj: null, active: false });
  });
}
const as = (uid, email) => env.authenticatedContext(uid, { email: email || `${uid}@x.com` }).firestore();

const auditData = (uid, recordId, action, table = 'operations', reason = null) => ({
  table_name: table, record_id: recordId, record_ref: 'OP-000001', action, user_id: uid, user_name: uid,
  old_data: null, new_data: {}, reason, created_at: serverTimestamp(),
});
const newOpData = (over = {}) => ({
  op_number: 1, op_date: '2026-12-17', ref_date: '2026-12-17', released_date: null,
  company_id: 'c1', company_name: 'Norte', company_cnpj: null,
  driver_name: 'João Silva', driver_document: null, driver_phone: null, truck_plate: 'ABC1D23', trailer_plate: null, vehicle_type: null, notes: null,
  status: 'aguardando', arrived_at: serverTimestamp(), arrived_by: 'conf',
  queued_at: null, queued_by: null, loading_started_at: null, loading_started_by: null, loading_finished_at: null, loading_finished_by: null,
  checked_at: null, checked_by: null, released_at: null, released_by: null,
  planned_g20: 300, planned_mini: 100, loaded_g20: 0, loaded_mini: 0, shipped_g20: 0, shipped_mini: 0,
  created_by: 'conf', created_at: serverTimestamp(), updated_at: serverTimestamp(), last_audit_id: 'a1', ...over,
});
function createOpBatch(db, { id = 'op1', uid = 'conf', op = {}, counter = 1, plate = 'ABC1D23', auditId = 'a1' } = {}) {
  const b = writeBatch(db);
  b.set(doc(db, 'counters', 'operations'), { value: counter });
  b.set(doc(db, 'active_plates', plate), { operation_id: id });
  b.set(doc(db, 'operations', id), newOpData({ truck_plate: plate, op_number: counter, last_audit_id: auditId, arrived_by: uid, created_by: uid, ...op }));
  b.set(doc(db, 'audit_logs', auditId), auditData(uid, id, 'INSERT'));
  return b.commit();
}
async function seedOp(status = 'aguardando', extra = {}) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'operations', 'op1'), newOpData({ status, arrived_at: new Date(), created_at: new Date(), updated_at: new Date(), ...extra }));
    await setDoc(doc(db, 'counters', 'operations'), { value: 1 });
    if (status !== 'expedido') await setDoc(doc(db, 'active_plates', 'ABC1D23'), { operation_id: 'op1' });
  });
}
function step(db, uid, patch, action = 'WORKFLOW', reason = null, auditId = 'a2') {
  const b = writeBatch(db);
  b.update(doc(db, 'operations', 'op1'), { ...patch, last_audit_id: auditId, updated_at: serverTimestamp() });
  b.set(doc(db, 'audit_logs', auditId), auditData(uid, 'op1', action, 'operations', reason));
  return b.commit();
}

console.log('Perfis');
await seed();
await t('usuário novo cria o próprio perfil INATIVO', () => assertSucceeds(setDoc(doc(as('novo'), 'profiles', 'novo'), { full_name: 'N', email: 'novo@x.com', role: 'supervisor_logistica', active: false, created_at: serverTimestamp(), updated_at: serverTimestamp() })));
await t('usuário novo NÃO pode criar perfil ativo/conferente', () => assertFails(setDoc(doc(as('novo2'), 'profiles', 'novo2'), { full_name: 'N', email: 'novo2@x.com', role: 'conferente', active: true, created_at: serverTimestamp(), updated_at: serverTimestamp() })));
await t('ninguém altera o próprio perfil de acesso (conferente)', () => assertFails(updateDoc(doc(as('conf'), 'profiles', 'conf'), { role: 'supervisor_logistica', updated_at: serverTimestamp() })));
await t('supervisor não ativa/promove ninguém', () => assertFails(updateDoc(doc(as('supl'), 'profiles', 'inativo'), { active: true, updated_at: serverTimestamp() })));
await t('conferente ativa outro usuário', () => assertSucceeds(updateDoc(doc(as('conf'), 'profiles', 'inativo'), { active: true, updated_at: serverTimestamp() })));
await t('usuário inativo não lê dados', async () => { await seed(); await assertFails(getDoc(doc(as('inativo'), 'companies', 'c1'))); });
await t('sem login não lê nada', () => assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'companies', 'c1'))));

console.log('Leitura / escrita por perfil');
await seed();
await t('supervisor lê empresas', () => assertSucceeds(getDoc(doc(as('supl'), 'companies', 'c1'))));
await t('supervisor industrial NÃO cria empresa', () => assertFails(setDoc(doc(as('supi'), 'companies', 'x'), { legal_name: 'X', active: true, created_by: 'supi', created_at: serverTimestamp(), updated_at: serverTimestamp() })));
await t('conferente cria empresa', () => assertSucceeds(setDoc(doc(as('conf'), 'companies', 'x'), { legal_name: 'X Ltda', trade_name: null, cnpj: null, phone: null, contact_person: null, notes: null, active: true, created_by: 'conf', created_at: serverTimestamp(), updated_at: serverTimestamp() })));
const compNew = (uid) => ({ legal_name: 'Y Ltda', trade_name: null, cnpj: null, phone: null, contact_person: null, notes: null, active: true, created_by: uid, created_at: serverTimestamp(), updated_at: serverTimestamp() });
await t('supervisor de logística cria empresa (+ auditoria)', async () => {
  const db = as('supl'); const b = writeBatch(db);
  b.set(doc(db, 'companies', 'y1'), compNew('supl'));
  b.set(doc(db, 'audit_logs', 'ca1'), auditData('supl', 'y1', 'INSERT', 'companies'));
  await assertSucceeds(b.commit());
});
await t('supervisor comercial cria empresa (+ auditoria)', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => setDoc(doc(ctx.firestore(), 'profiles', 'supc'), { full_name: 'supc', email: 'supc@x.com', role: 'supervisor_comercial', active: true, created_at: new Date(), updated_at: new Date() }));
  const db = as('supc'); const b = writeBatch(db);
  b.set(doc(db, 'companies', 'y2'), compNew('supc'));
  b.set(doc(db, 'audit_logs', 'ca2'), auditData('supc', 'y2', 'INSERT', 'companies'));
  await assertSucceeds(b.commit());
});
await t('supervisor de logística NÃO grava auditoria de operações', () => assertFails(setDoc(doc(as('supl'), 'audit_logs', 'zz'), auditData('supl', 'op1', 'UPDATE', 'operations'))));
await t('supervisor de logística NÃO cria operação/produção (continua somente leitura)', () => assertFails(setDoc(doc(as('supl'), 'counters', 'operations'), { value: 1 })));
await t('empresa não pode ser excluída', () => assertFails(deleteDoc(doc(as('conf'), 'companies', 'c1'))));

console.log('Operações');
await seed();
await t('conferente cria operação (contador + trava + auditoria)', () => assertSucceeds(createOpBatch(as('conf'))));
await t('supervisor NÃO cria operação', async () => { await seed(); await assertFails(createOpBatch(as('supl'), { uid: 'supl' })); });
await t('operação sem auditoria vinculada é recusada', async () => { await seed(); await assertFails(setDoc(doc(as('conf'), 'operations', 'op1'), newOpData())); });
await t('empresa inativa não aceita nova operação', async () => { await seed(); await assertFails(createOpBatch(as('conf'), { op: { company_id: 'c2' } })); });
await t('placa inválida recusada', async () => { await seed(); await assertFails(createOpBatch(as('conf'), { plate: 'AB', op: {} })); });
await t('número da operação deve seguir o contador', async () => { await seed(); await assertFails(createOpBatch(as('conf'), { op: { op_number: 7 } })); });
await t('segunda operação aberta com a mesma placa é recusada', async () => {
  await seed(); await seedOp('aguardando');
  await assertFails(createOpBatch(as('conf'), { id: 'op2', counter: 2, auditId: 'a9' }));
});
await t('operação não pode ser excluída', async () => { await seed(); await seedOp(); await assertFails(deleteDoc(doc(as('conf'), 'operations', 'op1'))); });

console.log('Fluxo');
await seed(); await seedOp('aguardando');
await t('supervisor NÃO altera status', () => assertFails(step(as('supl'), 'supl', { status: 'na_fila', queued_at: serverTimestamp(), queued_by: 'supl' })));
await t('conferente: aguardando → na fila', () => assertSucceeds(step(as('conf'), 'conf', { status: 'na_fila', queued_at: serverTimestamp(), queued_by: 'conf' })));
await t('não pula etapa (na fila → carregamento finalizado)', () => assertFails(step(as('conf'), 'conf', { status: 'carregamento_finalizado', loading_finished_at: serverTimestamp(), loading_finished_by: 'conf', loaded_g20: 10 }, 'WORKFLOW', null, 'a3')));
await t('horário da etapa deve ser o do servidor (não o do cliente)', () => assertFails(step(as('conf'), 'conf', { status: 'em_carregamento', loading_started_at: new Date('2020-01-01'), loading_started_by: 'conf' }, 'WORKFLOW', null, 'a4')));
await t('conferente: na fila → em carregamento', () => assertSucceeds(step(as('conf'), 'conf', { status: 'em_carregamento', loading_started_at: serverTimestamp(), loading_started_by: 'conf' }, 'WORKFLOW', null, 'a5')));
await t('auditoria de outro usuário é recusada', () => assertFails(step(as('conf'), 'conf2', { status: 'carregamento_finalizado', loading_finished_at: serverTimestamp(), loading_finished_by: 'conf', loaded_g20: 10, loaded_mini: 0 }, 'WORKFLOW', null, 'a6')));
await seed(); await seedOp('aguardando_liberacao', { loaded_g20: 100, loaded_mini: 0, queued_at: new Date(), loading_started_at: new Date(), loading_finished_at: new Date(), checked_at: new Date() });
await t('expedido maior que carregado é recusado', () => assertFails(step(as('conf'), 'conf', { status: 'expedido', released_at: serverTimestamp(), released_by: 'conf', released_date: '2026-12-17', ref_date: '2026-12-17', shipped_g20: 101, shipped_mini: 0 })));
await t('liberação exige remover a trava de placa no mesmo lote', () => assertFails(step(as('conf'), 'conf', { status: 'expedido', released_at: serverTimestamp(), released_by: 'conf', released_date: '2026-12-17', ref_date: '2026-12-17', shipped_g20: 100, shipped_mini: 0 }, 'WORKFLOW', null, 'a7')));
await t('liberação correta (expedido ≤ carregado + trava removida)', async () => {
  const db = as('conf'); const b = writeBatch(db);
  b.update(doc(db, 'operations', 'op1'), { status: 'expedido', released_at: serverTimestamp(), released_by: 'conf', released_date: '2026-12-17', ref_date: '2026-12-17', shipped_g20: 100, shipped_mini: 0, last_audit_id: 'a8', updated_at: serverTimestamp() });
  b.set(doc(db, 'audit_logs', 'a8'), auditData('conf', 'op1', 'WORKFLOW'));
  b.delete(doc(db, 'active_plates', 'ABC1D23'));
  await assertSucceeds(b.commit());
});

console.log('Correção');
await seed(); await seedOp('aguardando');
await t('correção SEM motivo é recusada', () => assertFails(step(as('conf'), 'conf', { driver_name: 'Novo Nome' }, 'CORRECTION', null)));
await t('correção com motivo curto é recusada', () => assertFails(step(as('conf'), 'conf', { driver_name: 'Novo Nome' }, 'CORRECTION', 'abc', 'a10')));
await t('correção com motivo é aceita', () => assertSucceeds(step(as('conf'), 'conf', { driver_name: 'Novo Nome' }, 'CORRECTION', 'Nome digitado errado', 'a11')));
await t('supervisor NÃO corrige', () => assertFails(step(as('supi'), 'supi', { driver_name: 'Outro Nome' }, 'CORRECTION', 'tentativa indevida', 'a12')));
await t('correção não pode alterar op_number', () => assertFails(step(as('conf'), 'conf', { op_number: 99 }, 'CORRECTION', 'motivo válido aqui', 'a13')));

console.log('Auditoria');
await t('auditoria é imutável (update)', () => assertFails(updateDoc(doc(as('conf'), 'audit_logs', 'a11'), { reason: 'adulterado' })));
await t('auditoria não pode ser excluída', () => assertFails(deleteDoc(doc(as('conf'), 'audit_logs', 'a11'))));
await t('supervisor lê auditoria', () => assertSucceeds(getDocs(collection(as('supl'), 'audit_logs'))));
await t('supervisor NÃO cria auditoria de operação', () => assertFails(setDoc(doc(as('supl'), 'audit_logs', 'z'), auditData('supl', 'op1', 'UPDATE'))));

console.log('Produção');
await seed();
const prod = (uid, id, over = {}, action = 'INSERT', reason = null) => {
  const db = as(uid); const b = writeBatch(db);
  b.set(doc(db, 'production_records', id), { production_date: '2026-12-17', shift: 'manha', product: 'G20', quantity: 500, notes: null, created_by: uid, created_at: serverTimestamp(), updated_at: serverTimestamp(), last_audit_id: `p-${id}`, ...over });
  b.set(doc(db, 'audit_logs', `p-${id}`), auditData(uid, id, action, 'production_records', reason));
  return b.commit();
};
await t('conferente lança produção', () => assertSucceeds(prod('conf', '2026-12-17_manha_G20')));
await t('id fora do padrão data_turno_produto é recusado', () => assertFails(prod('conf', 'qualquer')));
await t('supervisor NÃO lança produção', () => assertFails(prod('supi', '2026-12-17_tarde_G20', { shift: 'tarde', created_by: 'supi' })));
await t('quantidade zero/negativa recusada na criação', () => assertFails(prod('conf', '2026-12-17_noite_G20', { shift: 'noite', quantity: 0 })));
await t('correção de produção exige motivo', async () => {
  const db = as('conf'); const b = writeBatch(db);
  b.update(doc(db, 'production_records', '2026-12-17_manha_G20'), { quantity: 450, last_audit_id: 'pc1', updated_at: serverTimestamp() });
  b.set(doc(db, 'audit_logs', 'pc1'), auditData('conf', '2026-12-17_manha_G20', 'CORRECTION', 'production_records', null));
  await assertFails(b.commit());
});
await t('correção de produção com motivo (só quantidade/observações)', async () => {
  const db = as('conf'); const b = writeBatch(db);
  b.update(doc(db, 'production_records', '2026-12-17_manha_G20'), { quantity: 450, last_audit_id: 'pc2', updated_at: serverTimestamp() });
  b.set(doc(db, 'audit_logs', 'pc2'), auditData('conf', '2026-12-17_manha_G20', 'CORRECTION', 'production_records', 'Erro de digitação'));
  await assertSucceeds(b.commit());
});
await t('correção NÃO pode trocar turno/produto/data', async () => {
  const db = as('conf'); const b = writeBatch(db);
  b.update(doc(db, 'production_records', '2026-12-17_manha_G20'), { shift: 'tarde', last_audit_id: 'pc3', updated_at: serverTimestamp() });
  b.set(doc(db, 'audit_logs', 'pc3'), auditData('conf', '2026-12-17_manha_G20', 'CORRECTION', 'production_records', 'Troca indevida'));
  await assertFails(b.commit());
});
await t('produção não pode ser excluída', () => assertFails(deleteDoc(doc(as('conf'), 'production_records', '2026-12-17_manha_G20'))));

await env.cleanup();
console.log(`\n${pass} testes de regras OK, ${fails.length} falhas`);
process.exit(fails.length ? 1 : 0);
