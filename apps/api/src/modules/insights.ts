import { DateTime } from 'luxon';
import { DataSource } from 'typeorm';
import { SiteSetting } from '../entities';
import { notify } from './notify';

/** Statistiques simples et explicables : moyennes des mêmes jours de semaine. Aucune donnée ne quitte le serveur. */
export type Series = Map<string, number>;
export const ZONE = 'Africa/Tunis';
export const shift = (day: string, n: number) => DateTime.fromISO(day, { zone: 'utc' }).plus({ days: n }).toISODate()!;
const WEEKS = 8;
/** Valeurs du même jour de semaine, de la plus récente à la plus ancienne, sans remonter avant l'ouverture. */
export function sameWeekdays(s: Series, day: string, start: string, known: string) {
  const out: number[] = [];
  for (let w = 1; w <= WEEKS + 2 && out.length < WEEKS; w++) { const d = shift(day, -7 * w); if (d < start) break; if (d <= known) out.push(s.get(d) ?? 0); }
  return out;
}
/** Prévision d'un jour, ou null avec moins de trois semaines d'historique. Les semaines récentes comptent davantage. */
export function forecast(s: Series, day: string, start: string, known: string): number | null {
  const v = sameWeekdays(s, day, start, known); if (v.length < 3) return null;
  let a = 0, b = 0; v.forEach((x, i) => { const w = WEEKS + 2 - i; a += x * w; b += w; }); return a / b;
}
/** Écart moyen constaté si l'on avait prévu les 14 derniers jours avec la même méthode, en part des ventes réelles. */
export function reliability(s: Series, start: string, known: string): number | null {
  let err = 0, sum = 0, n = 0;
  for (let i = 0; i < 14; i++) { const d = shift(known, -i), f = forecast(s, d, start, shift(d, -1)); if (f == null) continue; const x = s.get(d) ?? 0; err += Math.abs(x - f); sum += x; n++; }
  return n >= 7 && sum > 0 ? err / sum : null;
}
/** Jour nettement hors de l'habitude : au moins deux écarts-types et cinq commandes de différence. */
export function anomaly(s: Series, day: string, start: string): { value: number; usual: number } | null {
  const v = sameWeekdays(s, day, start, shift(day, -1)); if (v.length < 4) return null;
  const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length), x = s.get(day) ?? 0;
  return Math.abs(x - m) >= 5 && Math.abs(x - m) > 2 * Math.max(sd, m * 0.15) ? { value: x, usual: Math.round(m) } : null;
}

export type ShopSeries = { id: string; name: string; start: string; orders: Series; sales: Series };
/** Commandes reçues et ventes nettes par jour et par boutique, sur les 120 derniers jours. */
export async function shopSeries(ds: DataSource, scope: string[] | null): Promise<ShopSeries[]> {
  const rows = await ds.query(`SELECT r.id, r.name->>'fr' name, (SELECT min((f."createdAt" AT TIME ZONE r.timezone)::date)::text FROM orders f WHERE f."restaurantId"=r.id AND f.status<>'SUBMITTED') start,
      (o."createdAt" AT TIME ZONE r.timezone)::date::text AS day, count(*) FILTER (WHERE o.status<>'SUBMITTED')::int orders, COALESCE(sum((o.total-(SELECT p."refundedAmount" FROM payments p WHERE p."orderId"=o.id))*1000) FILTER (WHERE o.status='COMPLETED'),0)::bigint sales
    FROM orders o JOIN restaurants r ON r.id=o."restaurantId" WHERE o."createdAt" > now()-interval '120 days' AND ($1::uuid[] IS NULL OR r.id=ANY($1)) GROUP BY r.id, 4 ORDER BY r."sortOrder"`, [scope]);
  const out = new Map<string, ShopSeries>();
  for (const x of rows) { if (!x.start) continue; const s = out.get(x.id) ?? { id: x.id, name: x.name, start: x.start, orders: new Map(), sales: new Map() }; s.orders.set(x.day, x.orders); s.sales.set(x.day, Number(x.sales)); out.set(x.id, s); }
  return [...out.values()];
}
export const today = () => DateTime.now().setZone(ZONE).toISODate()!;
export function anomalies(series: ShopSeries[], days: number, now = today()) {
  return series.flatMap((s) => Array.from({ length: days }, (_, i) => shift(now, -1 - i)).flatMap((day) => { const a = anomaly(s.orders, day, s.start); return a ? [{ shop: s.name, day, ...a }] : []; })).sort((a, b) => b.day.localeCompare(a.day));
}
/** Chaque matin à partir de 8 h : un email si la veille sort de l'ordinaire. Rien tant qu'aucune adresse n'est réglée. */
export async function dailyAlert(ds: DataSource, now: DateTime = DateTime.now().setZone(ZONE)) {
  const to = ((await ds.manager.findOneBy(SiteSetting, { key: 'alerts' }))?.value as any)?.email; if (!to || now.hour < 8) return;
  const day = now.toISODate()!;
  await ds.transaction(async (em) => {
    const r = await em.query(`INSERT INTO site_settings (key,value) VALUES ('alerts.last', jsonb_build_object('day',$1::text)) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value WHERE site_settings.value->>'day'<>$1 RETURNING key`, [day]); if (!r.length) return;
    const list = anomalies(await shopSeries(ds, null), 1, day); if (!list.length) return;
    const date = shift(day, -1).split('-').reverse().join('/');
    await notify(em, { email: to }, 'staff.alert', { date, message: list.map((a) => `${a.shop} : ${a.value} commande(s), contre ${a.usual} d’habitude ce jour-là.`).join('\n') }, 'alert');
  });
}
