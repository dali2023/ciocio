import { DateTime } from 'luxon';
import type { Response } from 'express';
import writeXlsx from 'write-excel-file/node';

type Cell = string | number | null | undefined;
/** Neutralise les formules injectées dans les champs libres. */
const safe = (v: Cell) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !/^\+?\d+$/.test(v) ? `'${v}` : v);
export function toCsv(head: string[], rows: Cell[][]) {
  const q = (v: Cell) => { const s = String(safe(v) ?? ''); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n');
}
export async function sendExport(res: Response, name: string, format: 'csv' | 'xlsx' = 'csv', head: string[], rows: Cell[][]) {
  const file = `${name}-${DateTime.now().setZone('Africa/Tunis').toISODate()}.${format}`;
  res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
  if (format === 'csv') { res.type('text/csv; charset=utf-8').send(toCsv(head, rows)); return; }
  const data = [head.map((value) => ({ value, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((v) => (v == null || v === '' ? null : typeof v === 'number' ? { value: v, type: Number } : { value: String(v), type: String })))];
  const buffer = await (writeXlsx as any)(data, { buffer: true });
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);
}
