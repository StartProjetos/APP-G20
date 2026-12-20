import { TIMEZONE } from './constants.js';

const nf = new Intl.NumberFormat('pt-BR');
export const fmtInt = (n) => (n === null || n === undefined || n === '' ? '—' : nf.format(Number(n)));

export function fmtMinutes(min) {
  if (min === null || min === undefined || min === '' || Number.isNaN(Number(min))) return '—';
  const m = Math.round(Number(min));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')} min` : `${h} h`;
}

const dtf = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const tf = new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE, hour: '2-digit', minute: '2-digit' });
const dayfmt = new Intl.DateTimeFormat('pt-BR', { timeZone: TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric' });

// Tolerantes a valores inválidos (ex.: texto no lugar de data) — nunca derrubam a tela
const safeDate = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; };
export const fmtDateTime = (iso) => { const d = iso ? safeDate(iso) : null; return d ? dtf.format(d).replace(',', '') : (iso ? String(iso) : '—'); };
export const fmtTime = (iso) => { const d = iso ? safeDate(iso) : null; return d ? tf.format(d) : (iso ? String(iso) : '—'); };
export const fmtDateTs = (iso) => { const d = iso ? safeDate(iso) : null; return d ? dayfmt.format(d) : (iso ? String(iso) : '—'); };

// "2026-12-16" -> "16/12/2026" (sem converter fuso)
export function fmtDate(ymd) {
  if (!ymd) return '—';
  const [y, m, d] = String(ymd).slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}
export function fmtMonth(ym) {
  const [y, m] = ym.split('-');
  return `${m}/${y}`;
}

// Data de hoje no fuso operacional, no formato YYYY-MM-DD
export function todayYmd(offsetDays = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date());
  if (!offsetDays) return parts;
  const [y, m, d] = parts.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}
export function monthStartYmd() {
  return todayYmd().slice(0, 8) + '01';
}
export function addDays(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// Converte "YYYY-MM-DDTHH:mm" (input datetime-local, horário de Belém UTC-3) em ISO UTC
export function localInputToIso(value) {
  if (!value) return null;
  return new Date(`${value}:00-03:00`).toISOString();
}
export function isoToLocalInput(iso) {
  if (!iso) return '';
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso)).reduce((a, x) => ({ ...a, [x.type]: x.value }), {});
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function elapsedMinutes(iso) {
  if (!iso) return null;
  return Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000);
}

export const fmtPlate = (p) => (p ? String(p).toUpperCase() : '—');
export const fmtCnpj = (c) => {
  const d = String(c || '').replace(/\D/g, '');
  if (d.length !== 14) return c || '—';
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
};

export function newUuid() {
  if (crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}
