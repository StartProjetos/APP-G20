import { serverTimestamp, where } from 'firebase/firestore';
import { col, ref, query, fetchDocs, transaction, guard, auditDoc, tsToIso, isoToTs, opRef, BusinessError } from './api.js';
import { getActor } from './actor.js';
import { normalizePlate } from '../utils/validators.js';
import { todayYmd } from '../utils/format.js';

const OPEN = ['aguardando', 'na_fila', 'em_carregamento', 'carregamento_finalizado', 'aguardando_liberacao'];
const TS = ['arrived_at', 'queued_at', 'loading_started_at', 'loading_finished_at', 'checked_at', 'released_at'];
const mins = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)) : null);
const GONE = 'A operação já foi atualizada por outro usuário. Atualize a tela.';

// Documento do Firestore → "linha" usada pela interface
export function toRow(id, d) {
  const r = { ...d, id };
  TS.forEach((k) => { r[k] = tsToIso(d[k]); });
  r.created_at = tsToIso(d.created_at);
  r.updated_at = tsToIso(d.updated_at);
  r.wait_minutes = mins(r.arrived_at, r.loading_started_at);
  r.loading_minutes = mins(r.loading_started_at, r.loading_finished_at);
  r.total_minutes = mins(r.arrived_at, r.released_at);
  return r;
}
const rows = (docs) => docs.map((d) => toRow(d.id, d));

// items: [{product, planned|qty_planned, loaded|qty_loaded, shipped|qty_shipped}] → {planned_g20, ...}
const itemsToFlat = (items, base) => {
  const out = {};
  items.forEach((i) => {
    const v = i[base] !== undefined ? i[base] : i[`qty_${base}`];
    if (v === undefined) return;
    out[`${base}_${i.product === 'G20' ? 'g20' : 'mini'}`] = v;
  });
  return out;
};

// Cria operação: contador sequencial + trava de placa + auditoria, tudo na mesma transação.
// O id do documento é o requestId do cliente → reenvio não duplica.
export async function createOperation(form, items, requestId) {
  const a = getActor();
  const plate = normalizePlate(form.truck_plate);
  const trailer = normalizePlate(form.trailer_plate) || null;
  const planned = { planned_g20: 0, planned_mini: 0, ...itemsToFlat(items, 'planned') };
  const id = requestId;
  return transaction(async (tx) => {
    const opR = ref('operations', id);
    const compR = ref('companies', form.company_id);
    const cntR = ref('counters', 'operations');
    const plateR = ref('active_plates', plate);
    const [opS, compS, cntS, plateS] = await Promise.all([tx.get(opR), tx.get(compR), tx.get(cntR), tx.get(plateR)]);
    if (opS.exists()) return toRow(id, opS.data());               // reenvio idempotente
    if (!compS.exists() || compS.data().active !== true) throw new BusinessError('Empresa inativa ou inexistente.');
    if (plateS.exists()) throw new BusinessError('Já existe uma operação em andamento para esta placa de caminhão.');
    const number = (cntS.exists() ? cntS.data().value : 0) + 1;
    const c = compS.data();
    const today = form.op_date || todayYmd();
    const data = {
      op_number: number, op_date: today, ref_date: today, released_date: null,
      company_id: form.company_id, company_name: c.trade_name || c.legal_name, company_cnpj: c.cnpj || null,
      driver_name: form.driver_name.trim(), driver_document: form.driver_document || null, driver_phone: form.driver_phone || null,
      truck_plate: plate, trailer_plate: trailer, vehicle_type: form.vehicle_type || null, notes: form.notes || null,
      status: 'aguardando',
      arrived_at: serverTimestamp(), arrived_by: a.uid,
      queued_at: null, queued_by: null, loading_started_at: null, loading_started_by: null,
      loading_finished_at: null, loading_finished_by: null, checked_at: null, checked_by: null, released_at: null, released_by: null,
      ...planned, loaded_g20: 0, loaded_mini: 0, shipped_g20: 0, shipped_mini: 0,
      created_by: a.uid, created_at: serverTimestamp(), updated_at: serverTimestamp(),
    };
    const au = auditDoc({ table: 'operations', recordId: id, recordRef: opRef(number), action: 'INSERT', newData: { status: 'aguardando', truck_plate: plate, planned_g20: data.planned_g20, planned_mini: data.planned_mini }, serverTimestamp });
    tx.set(cntR, { value: number });
    tx.set(plateR, { operation_id: id });
    tx.set(opR, { ...data, last_audit_id: au.ref.id });
    tx.set(au.ref, au.data);
    return { id, ...data, op_number: number, arrived_at: new Date().toISOString() };
  });
}

// Marcador de "horário do servidor" (trocado por serverTimestamp() na gravação)
const NOW = { __serverNow: true };
const iso = (v) => (v?.toDate ? v.toDate().toISOString() : v ?? null);

// Etapa do fluxo: valida o status atual dentro da transação
async function step(id, from, build) {
  const a = getActor();
  await transaction(async (tx) => {
    const r = ref('operations', id);
    const s = await tx.get(r);
    if (!s.exists()) throw new BusinessError('Operação não encontrada.');
    const cur = s.data();
    if (cur.status !== from) throw new BusinessError(GONE);
    const { plateRelease, ...patch } = build(cur, a);
    const au = auditDoc({
      table: 'operations', recordId: id, recordRef: opRef(cur.op_number), action: 'WORKFLOW',
      oldData: Object.fromEntries(Object.keys(patch).map((k) => [k, iso(cur[k])])),
      newData: Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === NOW ? '(horário do servidor)' : v])),
      serverTimestamp,
    });
    const fields = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === NOW ? serverTimestamp() : v]));
    tx.update(r, { ...fields, last_audit_id: au.ref.id, updated_at: serverTimestamp() });
    tx.set(au.ref, au.data);
    if (plateRelease) tx.delete(ref('active_plates', cur.truck_plate));
  });
}

export const enqueue = (id) => step(id, 'aguardando', (cur, a) => ({ status: 'na_fila', queued_at: NOW, queued_by: a.uid }));
export const startLoading = (id) => step(id, 'na_fila', (cur, a) => ({ status: 'em_carregamento', loading_started_at: NOW, loading_started_by: a.uid }));
export const finishLoading = (id, items) => step(id, 'em_carregamento', (cur, a) => {
  const q = itemsToFlat(items, 'loaded');
  assertQty(q, 'loaded');
  return { status: 'carregamento_finalizado', loading_finished_at: NOW, loading_finished_by: a.uid, loaded_g20: q.loaded_g20 ?? 0, loaded_mini: q.loaded_mini ?? 0 };
});
export const confirmQuantities = (id, items) => step(id, 'carregamento_finalizado', (cur, a) => {
  const q = itemsToFlat(items, 'loaded');
  assertQty(q, 'loaded');
  return { status: 'aguardando_liberacao', checked_at: NOW, checked_by: a.uid, loaded_g20: q.loaded_g20 ?? 0, loaded_mini: q.loaded_mini ?? 0 };
});
export const release = (id, items) => step(id, 'aguardando_liberacao', (cur, a) => {
  const q = itemsToFlat(items, 'shipped');
  assertQty(q, 'shipped');
  const g = q.shipped_g20 ?? 0; const m = q.shipped_mini ?? 0;
  if (g > cur.loaded_g20 || m > cur.loaded_mini) throw new BusinessError('A quantidade expedida não pode ser maior que a carregada.');
  const day = todayYmd();
  return { status: 'expedido', released_at: NOW, released_by: a.uid, released_date: day, ref_date: day, shipped_g20: g, shipped_mini: m, plateRelease: true };
});

function assertQty(q, kind) {
  const g = q[`${kind}_g20`] ?? 0; const m = q[`${kind}_mini`] ?? 0;
  if (![g, m].every((n) => Number.isInteger(n) && n >= 0)) throw new BusinessError('Quantidade inválida.');
  if (g + m <= 0) throw new BusinessError('Informe ao menos uma quantidade maior que zero.');
}

// Correção por perfil autorizado — exige motivo e gera auditoria com valores anterior/novo.
export async function correctOperation(id, header, items, reason) {
  if (!reason || reason.trim().length < 5) throw new BusinessError('Informe o motivo da correção (mínimo de 5 caracteres).');
  return transaction(async (tx) => {
    const r = ref('operations', id);
    const s = await tx.get(r);
    if (!s.exists()) throw new BusinessError('Operação não encontrada.');
    const cur = s.data();
    const patch = {};
    for (const [k, v] of Object.entries(header)) {
      if (TS.includes(k)) patch[k] = v ? isoToTs(v) : null;
      else patch[k] = v === '' ? null : v;
    }
    ['planned', 'loaded', 'shipped'].forEach((f) => Object.assign(patch, itemsToFlat(items, f)));

    let company = null;
    if (patch.company_id && patch.company_id !== cur.company_id) {
      const cs = await tx.get(ref('companies', patch.company_id));
      if (!cs.exists() || cs.data().active !== true) throw new BusinessError('Empresa inativa ou inexistente.');
      company = cs.data();
      patch.company_name = company.trade_name || company.legal_name;
      patch.company_cnpj = company.cnpj || null;
    }
    const nx = { ...cur, ...patch };
    if (patch.driver_name !== undefined && String(patch.driver_name).trim().length < 3) throw new BusinessError('Nome do motorista inválido.');
    if (nx.shipped_g20 > nx.loaded_g20 || nx.shipped_mini > nx.loaded_mini) throw new BusinessError('A quantidade expedida não pode ser maior que a carregada.');
    if (patch.truck_plate !== undefined && !/^[A-Z0-9]{7}$/.test(patch.truck_plate)) throw new BusinessError('Placa do caminhão deve ter 7 caracteres.');
    if (patch.trailer_plate && !/^[A-Z0-9]{7}$/.test(patch.trailer_plate)) throw new BusinessError('Placa da carreta deve ter 7 caracteres.');
    if (nx.status !== 'expedido' && !nx.arrived_at) throw new BusinessError('A data/hora de entrada é obrigatória.');

    // cronologia entre etapas preenchidas
    const seq = TS.map((k) => nx[k]).filter(Boolean).map((t) => (t.toDate ? t.toDate().getTime() : new Date(t).getTime()));
    if (seq.some((t, i) => i > 0 && t < seq[i - 1])) throw new BusinessError('Os horários das etapas devem estar em ordem cronológica.');

    // status "expedido" define a data de expedição; reabrir limpa
    if (nx.status === 'expedido') {
      if (!nx.released_at) throw new BusinessError('Para marcar como expedido, informe o horário de liberação/saída.');
      const ts = nx.released_at.toDate ? nx.released_at.toDate() : new Date(nx.released_at);
      const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Belem' }).format(ts);
      patch.released_date = ymd; patch.ref_date = ymd;
    } else {
      patch.released_date = null; patch.ref_date = nx.op_date;
    }

    // trava de placa
    const wasOpen = cur.status !== 'expedido';
    const willOpen = nx.status !== 'expedido';
    const newPlate = nx.truck_plate;
    const newLock = willOpen && (!wasOpen || newPlate !== cur.truck_plate) ? await tx.get(ref('active_plates', newPlate)) : null;
    if (newLock?.exists()) throw new BusinessError('Já existe uma operação em andamento para esta placa de caminhão.');

    const old = {}; const nw = {};
    const norm = (v) => (v?.toDate ? v.toDate().toISOString() : v ?? null);
    for (const k of Object.keys(patch)) {
      if (['released_date', 'ref_date', 'company_name', 'company_cnpj'].includes(k) && norm(cur[k]) === norm(patch[k])) continue;
      if (norm(cur[k]) !== norm(patch[k])) { old[k] = norm(cur[k]); nw[k] = norm(patch[k]); }
    }
    if (!Object.keys(nw).length) throw new BusinessError('Nenhuma alteração foi feita.');
    const au = auditDoc({ table: 'operations', recordId: id, recordRef: opRef(cur.op_number), action: 'CORRECTION', oldData: old, newData: nw, reason: reason.trim(), serverTimestamp });

    tx.update(r, { ...patch, last_audit_id: au.ref.id, updated_at: serverTimestamp() });
    tx.set(au.ref, au.data);
    if (wasOpen && (!willOpen || newPlate !== cur.truck_plate)) tx.delete(ref('active_plates', cur.truck_plate));
    if (willOpen && (!wasOpen || newPlate !== cur.truck_plate)) tx.set(ref('active_plates', newPlate), { operation_id: id });
    return toRow(id, { ...nx, ...patch });
  });
}

export async function listOpenOperations() {
  const d = await fetchDocs(query(col('operations'), where('status', 'in', OPEN)));
  return rows(d).sort((a, b) => String(a.arrived_at).localeCompare(String(b.arrived_at)));
}

export async function listShippedBetween(start, end) {
  const d = await fetchDocs(query(col('operations'), where('released_date', '>=', start), where('released_date', '<=', end)));
  return rows(d).filter((o) => o.status === 'expedido').sort((a, b) => String(b.released_at).localeCompare(String(a.released_at)));
}

// Filtros: start, end (ref_date), companyId, driver, plate, status, number
export async function searchOperations(f = {}) {
  const c = [];
  if (f.start) c.push(where('ref_date', '>=', f.start));
  if (f.end) c.push(where('ref_date', '<=', f.end));
  let list = rows(await fetchDocs(query(col('operations'), ...c)));
  if (f.companyId) list = list.filter((o) => o.company_id === f.companyId);
  if (f.driver) list = list.filter((o) => o.driver_name.toLowerCase().includes(f.driver.trim().toLowerCase()));
  if (f.plate) {
    const p = normalizePlate(f.plate);
    if (p) list = list.filter((o) => o.truck_plate.includes(p) || (o.trailer_plate || '').includes(p));
  }
  if (f.status) list = list.filter((o) => o.status === f.status);
  if (f.number) { const n = Number(String(f.number).replace(/\D/g, '')); if (n) list = list.filter((o) => o.op_number === n); }
  return list.sort((a, b) => String(b.arrived_at).localeCompare(String(a.arrived_at)));
}

export async function getOperation(id) {
  return guard(async () => {
    const { getDoc } = await import('firebase/firestore');
    const s = await getDoc(ref('operations', id));
    if (!s.exists()) throw new BusinessError('Operação não encontrada.');
    const op = toRow(id, s.data());
    const items = [
      { product: 'G20', qty_planned: op.planned_g20, qty_loaded: op.loaded_g20, qty_shipped: op.shipped_g20 },
      { product: 'MINI5', qty_planned: op.planned_mini, qty_loaded: op.loaded_mini, qty_shipped: op.shipped_mini },
    ];
    return { op, items };
  });
}

export async function getOperationAudit(opId) {
  const { auditRow } = await import('./audit.js');
  const d = await fetchDocs(query(col('audit_logs'), where('record_id', '==', opId)));
  return d.map(auditRow).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}
