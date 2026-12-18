import { listProduction } from './production.js';
import { listShippedBetween, listOpenOperations } from './operations.js';
import { addDays } from '../utils/format.js';

const sum = (a, f) => a.reduce((s, x) => s + Number(f(x) || 0), 0);
const avg = (a) => { const v = a.filter((x) => x !== null && x !== undefined); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

// Produção e expedição são calculadas separadamente (nunca somadas entre si).
export async function getSummary(start, end) {
  const [prod, shipped, open] = await Promise.all([listProduction({ start, end }), listShippedBetween(start, end), listOpenOperations()]);
  return {
    produced_g20: sum(prod.filter((r) => r.product === 'G20'), (r) => r.quantity),
    produced_mini: sum(prod.filter((r) => r.product === 'MINI5'), (r) => r.quantity),
    loaded_g20: sum(shipped, (o) => o.loaded_g20), loaded_mini: sum(shipped, (o) => o.loaded_mini),
    shipped_g20: sum(shipped, (o) => o.shipped_g20), shipped_mini: sum(shipped, (o) => o.shipped_mini),
    vehicles_served: shipped.length,
    queue_waiting: open.filter((o) => o.status === 'aguardando' || o.status === 'na_fila').length,
    loading_now: open.filter((o) => o.status === 'em_carregamento').length,
    pending_release: open.filter((o) => o.status === 'carregamento_finalizado' || o.status === 'aguardando_liberacao').length,
    avg_wait_min: avg(shipped.map((o) => o.wait_minutes)),
    avg_loading_min: avg(shipped.map((o) => o.loading_minutes)),
    avg_total_min: avg(shipped.map((o) => o.total_minutes)),
  };
}

export async function getDaily(start, end) {
  const [prod, shipped] = await Promise.all([listProduction({ start, end }), listShippedBetween(start, end)]);
  const days = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days.map((day) => {
    const p = prod.filter((r) => r.production_date === day);
    const s = shipped.filter((o) => o.released_date === day);
    return {
      day,
      produced_g20: sum(p.filter((r) => r.product === 'G20'), (r) => r.quantity),
      produced_mini: sum(p.filter((r) => r.product === 'MINI5'), (r) => r.quantity),
      shipped_g20: sum(s, (o) => o.shipped_g20), shipped_mini: sum(s, (o) => o.shipped_mini),
    };
  });
}
