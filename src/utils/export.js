import { APP_NAME } from './constants.js';
import { fmtDateTime } from './format.js';

// Colunas: { key, label, type?: 'number'|'text', fmt?: (value,row)=>string }
// Linhas: objetos com valores brutos.
const display = (col, row) => {
  const v = row[col.key];
  if (col.fmt) return col.fmt(v, row);
  return v === null || v === undefined ? '' : String(v);
};

const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const stamp = () => new Date().toISOString().slice(0, 10);

function headerInfo({ title, period, filters, user }) {
  return {
    system: APP_NAME,
    title,
    period: period || 'Todo o período',
    filters: filters || '',
    emitted: `Emitido em ${fmtDateTime(new Date().toISOString())}${user ? ` por ${user}` : ''}`,
  };
}

export async function exportPdf({ title, period, filters, user, columns, rows, totals }) {
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const h = headerInfo({ title, period, filters, user });
  const landscape = columns.length > 6;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();

  doc.setFillColor(46, 46, 136);
  doc.rect(0, 0, pageW, 58, 'F');
  try {
    const blob = await (await fetch(`${import.meta.env.BASE_URL}logo-minalba.png`)).blob();
    const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
    doc.addImage(dataUrl, 'PNG', pageW - 36 - 54, 2, 54, 54);
  } catch { /* logo opcional */ }
  doc.setTextColor(255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(h.system.toUpperCase(), 36, 26);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Minalba • Filial Belém — Relatório operacional', 36, 44);

  doc.setTextColor(20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(h.title, 36, 84);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(70);
  doc.text(`Período consultado: ${h.period}`, 36, 101);
  let y = 114;
  if (h.filters) {
    const lines = doc.splitTextToSize(`Filtros: ${h.filters}`, pageW - 72);
    doc.text(lines, 36, y);
    y += lines.length * 12;
  }
  doc.text(h.emitted, 36, y);
  y += 10;

  const body = rows.map((r) => columns.map((c) => display(c, r)));
  const foot = totals ? [columns.map((c) => (totals[c.key] !== undefined ? (c.fmt ? c.fmt(totals[c.key], totals) : String(totals[c.key])) : ''))] : undefined;
  autoTable(doc, {
    startY: y + 6,
    head: [columns.map((c) => c.label)],
    body,
    foot,
    styles: { fontSize: 8.5, cellPadding: 4, overflow: 'linebreak' },
    headStyles: { fillColor: [11, 79, 156], textColor: 255 },
    footStyles: { fillColor: [230, 238, 248], textColor: 20, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [247, 249, 252] },
    columnStyles: Object.fromEntries(columns.map((c, i) => [i, { halign: c.type === 'number' ? 'right' : 'left' }])),
    margin: { left: 36, right: 36, bottom: 40 },
    didDrawPage: () => {
      const pageH = doc.internal.pageSize.getHeight();
      doc.setFontSize(8);
      doc.setTextColor(120);
      doc.text(`${APP_NAME} — ${h.title}`, 36, pageH - 20);
      doc.text(`Página ${doc.internal.getNumberOfPages()}`, pageW - 36, pageH - 20, { align: 'right' });
    },
  });
  if (!rows.length) {
    doc.setFontSize(10);
    doc.text('Nenhum registro encontrado para os filtros informados.', 36, y + 30);
  }
  doc.save(`${slug(title)}-${stamp()}.pdf`);
}

export async function exportXlsx({ title, period, filters, user, columns, rows, totals }) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const h = headerInfo({ title, period, filters, user });
  const bold = (value, extra = {}) => ({ value, fontWeight: 'bold', ...extra });
  const data = [
    [bold(h.system.toUpperCase(), { fontSize: 14 })],
    [bold(h.title, { fontSize: 12 })],
    [{ value: `Período consultado: ${h.period}` }],
    ...(h.filters ? [[{ value: `Filtros: ${h.filters}` }]] : []),
    [{ value: h.emitted }],
    [],
    columns.map((c) => bold(c.label, { backgroundColor: '#0b4f9c', textColor: '#ffffff', align: c.type === 'number' ? 'right' : 'left' })),
  ];
  const cell = (c, row) => {
    const v = row[c.key];
    if (c.type === 'number') {
      const n = v === null || v === undefined || v === '' ? null : Number(v);
      return n === null || Number.isNaN(n) ? { value: '' } : { type: Number, value: n, format: '#,##0.##', align: 'right' };
    }
    return { value: display(c, row) };
  };
  rows.forEach((r) => data.push(columns.map((c) => cell(c, r))));
  if (totals) {
    data.push(columns.map((c, i) => {
      if (totals[c.key] !== undefined && c.type === 'number') return { type: Number, value: Number(totals[c.key]), format: '#,##0.##', fontWeight: 'bold', align: 'right' };
      if (totals[c.key] !== undefined) return bold(String(totals[c.key]));
      return i === 0 ? bold('TOTAL') : { value: '' };
    }));
  }
  const widths = columns.map((c) => {
    const longest = Math.max(c.label.length, ...rows.slice(0, 200).map((r) => display(c, r).length));
    return { width: Math.min(Math.max(longest + 2, 10), 48) };
  });
  await writeXlsxFile(data, { columns: widths, sheet: title.slice(0, 31).replace(/[\\/?*[\]:]/g, ' ') }).toFile(`${slug(title)}-${stamp()}.xlsx`);
}
