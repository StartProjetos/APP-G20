import { searchOperations } from './operations.js';
import { listProduction } from './production.js';
import { getDaily } from './dashboard.js';
import { listAudit } from './audit.js';
import { changedFields } from '../components/AuditDiff.jsx';
import { AUDIT_ACTIONS, AUDIT_TABLES, PRODUCT_SHORT, SHIFTS, STATUS } from '../utils/constants.js';
import { addDays, fmtDate, fmtDateTime, fmtInt, fmtMinutes, fmtMonth, fmtPlate } from '../utils/format.js';

const num = (v) => (v === null || v === undefined ? null : Number(v));
const avg = (arr) => { const a = arr.filter((x) => x !== null && x !== undefined && !Number.isNaN(Number(x))).map(Number); return a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; };
const max = (arr) => { const a = arr.filter((x) => x !== null && x !== undefined).map(Number); return a.length ? Math.max(...a) : null; };
const sum = (arr) => arr.reduce((s, x) => s + Number(x || 0), 0);
const cmp = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

// aplica filtro de produto: zera as colunas do outro produto
function applyProduct(rows, product) {
  if (!product) return rows;
  const keep = product === 'G20' ? 'g20' : 'mini';
  const drop = product === 'G20' ? 'mini' : 'g20';
  return rows
    .filter((o) => ['planned', 'loaded', 'shipped'].some((k) => o[`${k}_${keep}`] > 0))
    .map((o) => ({ ...o, planned_g20: drop === 'g20' ? 0 : o.planned_g20, loaded_g20: drop === 'g20' ? 0 : o.loaded_g20, shipped_g20: drop === 'g20' ? 0 : o.shipped_g20,
      planned_mini: drop === 'mini' ? 0 : o.planned_mini, loaded_mini: drop === 'mini' ? 0 : o.loaded_mini, shipped_mini: drop === 'mini' ? 0 : o.shipped_mini }));
}

const showG20 = (p) => !p || p === 'G20';
const showMini = (p) => !p || p === 'MINI5';

function aggregate(label, ops) {
  return {
    label,
    vehicles: ops.length,
    loaded_g20: sum(ops.map((o) => o.loaded_g20)), loaded_mini: sum(ops.map((o) => o.loaded_mini)),
    shipped_g20: sum(ops.map((o) => o.shipped_g20)), shipped_mini: sum(ops.map((o) => o.shipped_mini)),
    avg_wait: avg(ops.map((o) => num(o.wait_minutes))), max_wait: max(ops.map((o) => num(o.wait_minutes))),
    avg_loading: avg(ops.map((o) => num(o.loading_minutes))), max_loading: max(ops.map((o) => num(o.loading_minutes))),
    avg_total: avg(ops.map((o) => num(o.total_minutes))),
  };
}

function groupRows(ops, keyFn, labelFn, sortFn) {
  const map = new Map();
  ops.forEach((o) => { const k = keyFn(o); if (!map.has(k)) map.set(k, []); map.get(k).push(o); });
  return [...map.entries()].sort(sortFn || ((a, b) => cmp(a[0], b[0]))).map(([k, list]) => ({ key: k, ...aggregate(labelFn(k, list), list) }));
}

const minCol = (key, label) => ({ key, label: `${label}`, type: 'number', fmt: (v) => fmtMinutes(v) });
const intCol = (key, label) => ({ key, label, type: 'number', fmt: (v) => fmtInt(v) });

function expeditionColumns(first, product) {
  return [
    { key: 'label', label: first },
    intCol('vehicles', 'Veículos'),
    ...(showG20(product) ? [intCol('loaded_g20', 'G20 carregados'), intCol('shipped_g20', 'G20 expedidos')] : []),
    ...(showMini(product) ? [intCol('loaded_mini', 'Mini carregados'), intCol('shipped_mini', 'Mini expedidos')] : []),
    minCol('avg_total', 'Tempo médio total'),
  ];
}
function totalsOf(ops, cols) {
  const t = aggregate('TOTAL', ops);
  return Object.fromEntries(cols.map((c) => [c.key, t[c.key]]));
}

const OPS_ONLY_SHIPPED = (rows) => rows.filter((o) => o.status === 'expedido');

export const REPORTS = [
  {
    id: 'exp-diaria', title: 'Expedição diária', source: 'ops',
    build: (ops, f) => {
      const data = groupRows(OPS_ONLY_SHIPPED(ops), (o) => o.released_date, (k) => fmtDate(k));
      const columns = expeditionColumns('Dia', f.product);
      return { columns, rows: data, totals: totalsOf(OPS_ONLY_SHIPPED(ops), columns) };
    },
  },
  {
    id: 'exp-mensal', title: 'Expedição mensal', source: 'ops',
    build: (ops, f) => {
      const data = groupRows(OPS_ONLY_SHIPPED(ops), (o) => String(o.released_date).slice(0, 7), (k) => fmtMonth(k));
      const columns = expeditionColumns('Mês', f.product);
      return { columns, rows: data, totals: totalsOf(OPS_ONLY_SHIPPED(ops), columns) };
    },
  },
  {
    id: 'exp-empresa', title: 'Expedição por empresa', source: 'ops',
    build: (ops, f) => {
      const data = groupRows(OPS_ONLY_SHIPPED(ops), (o) => o.company_name, (k) => k);
      const columns = expeditionColumns('Empresa / distribuidor', f.product);
      return { columns, rows: data, totals: totalsOf(OPS_ONLY_SHIPPED(ops), columns) };
    },
  },
  {
    id: 'exp-motorista', title: 'Expedição por motorista', source: 'ops',
    build: (ops, f) => {
      const data = groupRows(OPS_ONLY_SHIPPED(ops), (o) => o.driver_name.toUpperCase(), (k, l) => l[0].driver_name);
      const columns = expeditionColumns('Motorista', f.product);
      return { columns, rows: data, totals: totalsOf(OPS_ONLY_SHIPPED(ops), columns) };
    },
  },
  {
    id: 'exp-placa', title: 'Expedição por placa', source: 'ops',
    build: (ops, f) => {
      const data = groupRows(OPS_ONLY_SHIPPED(ops), (o) => o.truck_plate, (k) => fmtPlate(k));
      const columns = expeditionColumns('Placa do caminhão', f.product);
      return { columns, rows: data, totals: totalsOf(OPS_ONLY_SHIPPED(ops), columns) };
    },
  },
  {
    id: 'viagens', title: 'Histórico de viagens', source: 'ops',
    build: (ops, f) => {
      const rows = ops.map((o) => ({
        op: `OP-${String(o.op_number).padStart(6, '0')}`, date: fmtDate(o.ref_date), company: o.company_name, driver: o.driver_name,
        plate: fmtPlate(o.truck_plate), trailer: o.trailer_plate ? fmtPlate(o.trailer_plate) : '', status: STATUS[o.status]?.label,
        planned_g20: o.planned_g20, planned_mini: o.planned_mini, loaded_g20: o.loaded_g20, loaded_mini: o.loaded_mini,
        shipped_g20: o.shipped_g20, shipped_mini: o.shipped_mini, arrived: fmtDateTime(o.arrived_at), released: o.released_at ? fmtDateTime(o.released_at) : '—',
        total: num(o.total_minutes),
      }));
      const columns = [
        { key: 'op', label: 'Operação' }, { key: 'date', label: 'Data' }, { key: 'company', label: 'Empresa' }, { key: 'driver', label: 'Motorista' },
        { key: 'plate', label: 'Placa' }, { key: 'trailer', label: 'Carreta' }, { key: 'status', label: 'Status' },
        ...(showG20(f.product) ? [intCol('planned_g20', 'G20 prev.'), intCol('loaded_g20', 'G20 carr.'), intCol('shipped_g20', 'G20 exp.')] : []),
        ...(showMini(f.product) ? [intCol('planned_mini', 'Mini prev.'), intCol('loaded_mini', 'Mini carr.'), intCol('shipped_mini', 'Mini exp.')] : []),
        { key: 'arrived', label: 'Entrada' }, { key: 'released', label: 'Saída' }, minCol('total', 'Tempo total'),
      ];
      const totals = {};
      columns.filter((c) => c.type === 'number' && c.key !== 'total').forEach((c) => { totals[c.key] = sum(rows.map((r) => r[c.key])); });
      return { columns, rows, totals };
    },
  },
  {
    id: 'veiculos', title: 'Quantidade de veículos atendidos', source: 'ops',
    build: (ops) => {
      const shipped = OPS_ONLY_SHIPPED(ops);
      const rows = groupRows(shipped, (o) => o.released_date, (k) => fmtDate(k));
      const columns = [{ key: 'label', label: 'Dia' }, intCol('vehicles', 'Veículos atendidos')];
      return { columns, rows, totals: { vehicles: shipped.length } };
    },
  },
  {
    id: 'tempo-espera', title: 'Tempo médio de espera', source: 'ops',
    build: (ops) => {
      const shipped = OPS_ONLY_SHIPPED(ops);
      const rows = groupRows(shipped, (o) => o.company_name, (k) => k);
      const columns = [{ key: 'label', label: 'Empresa / distribuidor' }, intCol('vehicles', 'Veículos'), minCol('avg_wait', 'Espera média'), minCol('max_wait', 'Maior espera')];
      const t = aggregate('TOTAL', shipped);
      return { columns, rows, totals: { vehicles: t.vehicles, avg_wait: t.avg_wait, max_wait: t.max_wait } };
    },
  },
  {
    id: 'tempo-carregamento', title: 'Tempo médio de carregamento', source: 'ops',
    build: (ops) => {
      const shipped = OPS_ONLY_SHIPPED(ops);
      const rows = groupRows(shipped, (o) => o.released_date, (k) => fmtDate(k));
      const columns = [{ key: 'label', label: 'Dia' }, intCol('vehicles', 'Veículos'), minCol('avg_loading', 'Carregamento médio'), minCol('max_loading', 'Maior carregamento')];
      const t = aggregate('TOTAL', shipped);
      return { columns, rows, totals: { vehicles: t.vehicles, avg_loading: t.avg_loading, max_loading: t.max_loading } };
    },
  },
  {
    id: 'producao', title: 'Produção por período', source: 'prod',
    build: (recs, f) => {
      const map = new Map();
      recs.forEach((r) => {
        const k = `${r.production_date}|${r.shift}`;
        if (!map.has(k)) map.set(k, { date: r.production_date, shift: r.shift, g20: 0, mini: 0 });
        map.get(k)[r.product === 'G20' ? 'g20' : 'mini'] += r.quantity;
      });
      const order = Object.keys(SHIFTS);
      const rows = [...map.values()].sort((a, b) => cmp(a.date, b.date) || order.indexOf(a.shift) - order.indexOf(b.shift))
        .map((r) => ({ day: fmtDate(r.date), shift: SHIFTS[r.shift], g20: r.g20, mini: r.mini }));
      const columns = [{ key: 'day', label: 'Data' }, { key: 'shift', label: 'Turno' },
        ...(showG20(f.product) ? [intCol('g20', 'G20 produzidos')] : []), ...(showMini(f.product) ? [intCol('mini', 'Mini potes produzidos')] : [])];
      return { columns, rows, totals: { g20: sum(rows.map((r) => r.g20)), mini: sum(rows.map((r) => r.mini)) } };
    },
  },
  {
    id: 'comparativo', title: 'Comparativo produção × expedição', source: 'daily',
    build: (days, f) => {
      const rows = days.map((d) => ({ day: fmtDate(d.day), pg: Number(d.produced_g20), sg: Number(d.shipped_g20), dg: Number(d.produced_g20) - Number(d.shipped_g20),
        pm: Number(d.produced_mini), sm: Number(d.shipped_mini), dm: Number(d.produced_mini) - Number(d.shipped_mini) }));
      const columns = [{ key: 'day', label: 'Dia' },
        ...(showG20(f.product) ? [intCol('pg', 'G20 produzido'), intCol('sg', 'G20 expedido'), intCol('dg', 'Diferença G20')] : []),
        ...(showMini(f.product) ? [intCol('pm', 'Mini produzido'), intCol('sm', 'Mini expedido'), intCol('dm', 'Diferença Mini')] : [])];
      const totals = {};
      ['pg', 'sg', 'dg', 'pm', 'sm', 'dm'].forEach((k) => { totals[k] = sum(rows.map((r) => r[k])); });
      return { columns, rows, totals };
    },
  },
  {
    id: 'auditoria', title: 'Histórico de correções e auditoria', source: 'audit',
    build: (logs) => {
      const rows = logs.map((a) => ({
        when: fmtDateTime(a.created_at), user: a.user_name || 'sistema', kind: AUDIT_TABLES[a.table_name] || a.table_name, ref: a.record_ref || '',
        action: AUDIT_ACTIONS[a.action] || a.action, reason: a.reason || '',
        changes: changedFields(a).map((c) => `${c.label}: ${c.from} → ${c.to}`).join(' | '),
      }));
      const columns = [{ key: 'when', label: 'Data/hora' }, { key: 'user', label: 'Usuário' }, { key: 'kind', label: 'Registro' }, { key: 'ref', label: 'Referência' },
        { key: 'action', label: 'Tipo' }, { key: 'reason', label: 'Motivo' }, { key: 'changes', label: 'Alterações (anterior → novo)' }];
      return { columns, rows };
    },
  },
];

// Busca os dados necessários e monta o relatório
export async function runReport(id, f) {
  const def = REPORTS.find((r) => r.id === id);
  let source;
  if (def.source === 'ops') {
    const exp = id !== 'viagens';
    const ops = await searchOperations({
      start: f.start, end: f.end, companyId: f.companyId, driver: f.driver, plate: f.plate,
      status: exp ? (f.status && f.status === 'expedido' ? 'expedido' : 'expedido') : f.status,
    });
    source = applyProduct(ops, f.product);
  } else if (def.source === 'prod') {
    source = await listProduction({ start: f.start, end: f.end, product: f.product });
  } else if (def.source === 'daily') {
    const start = f.start < addDays(f.end, -365) ? addDays(f.end, -365) : f.start;
    source = await getDaily(start, f.end);
  } else {
    source = await listAudit({ start: f.start, end: f.end });
  }
  return { def, ...def.build(source, f) };
}

export function describeFilters(f, companies) {
  const parts = [];
  if (f.companyId) parts.push(`Empresa: ${companies.find((c) => c.id === f.companyId)?.trade_name || companies.find((c) => c.id === f.companyId)?.legal_name || ''}`);
  if (f.driver) parts.push(`Motorista: ${f.driver}`);
  if (f.plate) parts.push(`Placa: ${f.plate.toUpperCase()}`);
  if (f.product) parts.push(`Produto: ${PRODUCT_SHORT[f.product]}`);
  if (f.status) parts.push(`Status: ${STATUS[f.status]?.label}`);
  return parts.join(' • ');
}
