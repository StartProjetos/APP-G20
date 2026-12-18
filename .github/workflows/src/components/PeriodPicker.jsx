import { addDays, monthStartYmd, todayYmd } from '../utils/format.js';

export const PERIODS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'ontem', label: 'Ontem' },
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'mes', label: 'Mês atual' },
  { id: 'custom', label: 'Período personalizado' },
];

export function resolvePeriod(id, custom) {
  const today = todayYmd();
  switch (id) {
    case 'hoje': return { start: today, end: today };
    case 'ontem': { const y = addDays(today, -1); return { start: y, end: y }; }
    case '7d': return { start: addDays(today, -6), end: today };
    case '30d': return { start: addDays(today, -29), end: today };
    case 'mes': return { start: monthStartYmd(), end: today };
    default: return { start: custom?.start || today, end: custom?.end || today };
  }
}

export default function PeriodPicker({ value, custom, onChange }) {
  return (
    <div className="period-picker">
      <select value={value} onChange={(e) => onChange(e.target.value, custom)} aria-label="Período">
        {PERIODS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      {value === 'custom' && (
        <>
          <input type="date" value={custom.start} max={custom.end} onChange={(e) => onChange('custom', { ...custom, start: e.target.value })} aria-label="Data inicial" />
          <span className="muted">até</span>
          <input type="date" value={custom.end} min={custom.start} onChange={(e) => onChange('custom', { ...custom, end: e.target.value })} aria-label="Data final" />
        </>
      )}
    </div>
  );
}
