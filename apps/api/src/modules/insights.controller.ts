import { Body, Controller, Get, Put, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsInt, IsOptional, IsEmail, IsUUID, Matches, Max, Min, ArrayMaxSize, ValidateNested, IsIn, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';
import type { Response } from 'express';
import { DateTime } from 'luxon';
import { DataSource } from 'typeorm';
import { Me, Staff, StaffCtx } from '../common/auth';
import { bad } from '../common/errors';
import { audit } from '../common/events';
import { Restaurant, SalesTarget, SiteSetting } from '../entities';
import { sendExport } from './export';
import { anomalies, forecast, reliability, Series, shift, shopSeries, today, ZONE } from './insights';

const DAY = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
class RangeQuery { @IsOptional() @Matches(DAY) from?: string; @IsOptional() @Matches(DAY) to?: string; @IsOptional() @IsUUID() restaurantId?: string }
const DIMS = {
  shop: `r.name->>'fr'`, day: `to_char(o."createdAt" AT TIME ZONE r.timezone,'YYYY-MM-DD')`, month: `to_char(o."createdAt" AT TIME ZONE r.timezone,'YYYY-MM')`, weekday: `extract(isodow FROM o."createdAt" AT TIME ZONE r.timezone)::int::text`, hour: `to_char(o."createdAt" AT TIME ZONE r.timezone,'HH24')`,
  mode: `o.fulfillment::text`, payment: `o."paymentMethod"::text`, sector: `COALESCE(o.address->>'sector','—')`, category: `COALESCE(c.name->>'fr','—')`, product: `i.product->'name'->>'fr'`,
} as const;
type Dim = keyof typeof DIMS;
class PivotQuery extends RangeQuery { @IsIn(Object.keys(DIMS)) row: Dim; @ValidateIf((_, v) => !!v) @IsIn(Object.keys(DIMS)) col?: Dim; @IsIn(['sales', 'orders', 'qty']) metric: 'sales' | 'orders' | 'qty'; @IsOptional() @IsIn(['csv', 'xlsx']) format?: 'csv' | 'xlsx' }
class TargetDto { @IsUUID() restaurantId: string; @ValidateIf((_, v) => v != null) @IsInt() @Min(1) @Max(9_000_000_000) amount: number | null }
class TargetsDto { @Matches(MONTH) month: string; @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => TargetDto) items: TargetDto[] }
class AlertsDto { @ValidateIf((_, v) => !!v) @IsEmail({}, { message: 'Adresse email invalide.' }) email?: string | null }

const NET = `(o.total-(SELECT p."refundedAmount" FROM payments p WHERE p."orderId"=o.id))*1000`;
const LOCAL = `(o."createdAt" AT TIME ZONE r.timezone)::date`, IN = `($1::uuid[] IS NULL OR o."restaurantId"=ANY($1))`;

@ApiTags('Back-office – analyses')
@Controller('api/v1/admin/insights')
export class InsightsController {
  constructor(private db: DataSource) {}
  private range(q: RangeQuery) {
    const to = q.to ?? today(), from = q.from ?? shift(to, -29), len = DateTime.fromISO(to).diff(DateTime.fromISO(from), 'days').days + 1;
    if (!(len >= 1 && len <= 731)) throw bad('INVALID_DATE', 'Choisissez une période de deux ans au plus.');
    return { from, to, len: Math.round(len), prevFrom: shift(from, -Math.round(len)), prevTo: shift(from, -1) };
  }
  @Get() @Staff('reports.read') async overview(@Me() me: StaffCtx, @Query() q: RangeQuery) {
    const scope = me.scope(q.restaurantId || undefined), { from, to, prevFrom, prevTo } = this.range(q), O = `FROM orders o JOIN restaurants r ON r.id=o."restaurantId" WHERE ${IN} AND o.status<>'SUBMITTED'`;
    const head = (a: string, b: string) => this.db.query(`SELECT COALESCE(sum(${NET}) FILTER (WHERE o.status='COMPLETED'),0)::bigint sales, count(*)::int orders, count(*) FILTER (WHERE o.status='COMPLETED')::int completed, count(*) FILTER (WHERE o.status IN ('REJECTED','CANCELLED'))::int lost,
        count(DISTINCT o."contactPhone") FILTER (WHERE o.status='COMPLETED')::int customers, count(DISTINCT o."contactPhone") FILTER (WHERE o.status='COMPLETED' AND EXISTS (SELECT 1 FROM orders b WHERE b."contactPhone"=o."contactPhone" AND b.status='COMPLETED' AND b."createdAt"<o."createdAt"))::int AS "returning" ${O} AND ${LOCAL} BETWEEN $2::date AND $3::date AND o."contactPhone"<>'-'`, [scope, a, b]);
    const [[now], [before], heat, trend, segments, series] = await Promise.all([
      head(from, to), head(prevFrom, prevTo),
      this.db.query(`SELECT extract(isodow FROM o."createdAt" AT TIME ZONE r.timezone)::int "day", extract(hour FROM o."createdAt" AT TIME ZONE r.timezone)::int "hour", count(*)::int n ${O} AND ${LOCAL} BETWEEN $2::date AND $3::date GROUP BY 1,2`, [scope, from, to]),
      this.db.query(`SELECT i.product->'name'->>'fr' name, COALESCE(sum(i.quantity) FILTER (WHERE ${LOCAL}>=$3::date),0)::int now, COALESCE(sum(i.quantity) FILTER (WHERE ${LOCAL}<$3::date),0)::int before
        FROM order_items i JOIN orders o ON o.id=i."orderId" JOIN restaurants r ON r.id=o."restaurantId" WHERE ${IN} AND o.status='COMPLETED' AND ${LOCAL} BETWEEN $2::date AND $4::date GROUP BY 1`, [scope, prevFrom, from, to]),
      // Clients identifiés par leur téléphone, avec ou sans compte.
      this.db.query(`SELECT CASE WHEN age>180 THEN 'lost' WHEN age>60 THEN 'sleeping' WHEN n>=3 THEN 'loyal' WHEN n=1 THEN 'fresh' ELSE 'regular' END seg, count(*)::int n, (sum(total)*1000)::bigint sales FROM
        (SELECT o."contactPhone", count(*) n, sum(o.total) total, extract(day FROM now()-max(o."createdAt")) age FROM orders o WHERE ${IN} AND o.status='COMPLETED' AND o."contactPhone"<>'-' GROUP BY 1) x GROUP BY 1`, [scope]),
      shopSeries(this.db, scope),
    ]);
    const n = (x: any) => ({ ...x, sales: Number(x.sales), basket: x.completed ? Math.round(Number(x.sales) / x.completed) : 0 }), diff = trend.map((x: any) => ({ ...x, delta: x.now - x.before })).filter((x: any) => Math.abs(x.delta) >= 3).sort((a: any, b: any) => b.delta - a.delta);
    return { from, to, prevFrom, prevTo, now: n(now), before: n(before), heat, rising: diff.filter((x: any) => x.delta > 0).slice(0, 6), falling: diff.filter((x: any) => x.delta < 0).reverse().slice(0, 6), segments: segments.map((x: any) => ({ ...x, sales: Number(x.sales) })), anomalies: anomalies(series, 14).slice(0, 12) };
  }
  /** Tableau croisé : deux axes au choix. Les noms de colonnes viennent d'une liste fermée, jamais de la requête. */
  @Get('pivot') @Staff('reports.read') async pivot(@Me() me: StaffCtx, @Query() q: PivotQuery, @Res() res: Response) {
    const scope = me.scope(q.restaurantId || undefined), { from, to } = this.range(q), dims = [q.row, q.col].filter(Boolean) as Dim[], items = q.metric === 'qty' || dims.some((d) => d === 'product' || d === 'category');
    const value = q.metric === 'orders' ? `count(DISTINCT o.id)::int` : q.metric === 'qty' ? `sum(i.quantity)::int` : items ? `(sum(i.total)*1000)::bigint` : `sum(${NET})::bigint`;
    const rows: { r: string; c: string; v: string | number }[] = await this.db.query(`SELECT ${DIMS[q.row]} r, ${q.col ? DIMS[q.col] : `''`} c, ${value} v FROM orders o JOIN restaurants r ON r.id=o."restaurantId" ${items ? `JOIN order_items i ON i."orderId"=o.id LEFT JOIN products pr ON pr.id=i."productId" LEFT JOIN categories c ON c.id=pr."categoryId"` : ''} WHERE ${IN} AND o.status='COMPLETED' AND ${LOCAL} BETWEEN $2::date AND $3::date GROUP BY 1,2`, [scope, from, to]);
    const sum = (k: 'r' | 'c') => { const m = new Map<string, number>(); for (const x of rows) m.set(x[k], (m.get(x[k]) ?? 0) + Number(x.v)); return m; }, time = (d?: Dim) => !!d && ['day', 'month', 'weekday', 'hour'].includes(d);
    const keys = (k: 'r' | 'c', d?: Dim) => { const m = sum(k); return [...m.keys()].sort((a, b) => (time(d) ? a.localeCompare(b) : m.get(b)! - m.get(a)!)); };
    const rk = keys('r', q.row).slice(0, 400), cols = q.col ? keys('c', q.col) : [], cut = q.format ? cols : cols.slice(0, 24), cell = new Map(rows.map((x) => [`${x.r}\0${x.c}`, Number(x.v)]));
    const out = { from, to, items, cols: cut, moreCols: cols.length - cut.length, rows: rk.map((r) => ({ key: r, cells: cut.map((c) => cell.get(`${r}\0${c}`) ?? 0), total: rows.filter((x) => x.r === r).reduce((a, x) => a + Number(x.v), 0) })) };
    if (!q.format) { res.json(out); return; }
    const f = (v: number) => (q.metric === 'sales' ? v / 1000 : v); await audit(this.db.manager, me.actor, 'export.pivot', 'export', null, q.restaurantId ?? null, null, { row: q.row, col: q.col, metric: q.metric, from, to });
    await sendExport(res, 'analyse', q.format, ['', ...cut, 'Total'], out.rows.map((x) => [x.key, ...x.cells.map(f), f(x.total)]));
  }
  /** Sept prochains jours, et quantités par produit pour demain. */
  @Get('forecast') @Staff('reports.read') async forecast(@Me() me: StaffCtx, @Query() q: RangeQuery) {
    const scope = me.scope(q.restaurantId || undefined), now = today(), known = shift(now, -1), series = await shopSeries(this.db, scope), next = Array.from({ length: 7 }, (_, i) => shift(now, i + 1));
    const shops = series.map((s) => ({ id: s.id, name: s.name, reliability: reliability(s.orders, s.start, known), days: next.map((day) => { const o = forecast(s.orders, day, s.start, known), v = forecast(s.sales, day, s.start, known); return { day, orders: o == null ? null : Math.round(o), sales: v == null ? null : Math.round(v) }; }) }));
    // Quantités à la date de retrait ou de livraison : c'est le jour où le produit doit être prêt.
    const slot = `(o."slotStart" AT TIME ZONE r.timezone)::date`, st = `o.status NOT IN ('SUBMITTED','REJECTED','CANCELLED')`;
    const rows = await this.db.query(`SELECT i."productId" id, max(i.product->'name'->>'fr') name, ${slot}::text AS day, sum(i.quantity)::int qty FROM order_items i JOIN orders o ON o.id=i."orderId" JOIN restaurants r ON r.id=o."restaurantId" WHERE ${IN} AND ${st} AND ${slot} BETWEEN $2::date AND $3::date GROUP BY 1,3`, [scope, shift(now, -80), next[0]]);
    const [{ start }] = await this.db.query(`SELECT min(${slot})::text start FROM orders o JOIN restaurants r ON r.id=o."restaurantId" WHERE ${IN} AND ${st}`, [scope]), by = new Map<string, { name: string; s: Series }>();
    for (const x of rows) { const p = by.get(x.id) ?? { name: x.name, s: new Map() }; p.s.set(x.day, x.qty); by.set(x.id, p); }
    const products = !start ? [] : [...by.values()].map(({ name, s }) => { const f = forecast(s, next[0], start, known), booked = s.get(next[0]) ?? 0; return { name, booked, expected: f == null ? null : Math.max(Math.ceil(f), booked) }; }).filter((x) => x.booked || x.expected).sort((a, b) => (b.expected ?? b.booked) - (a.expected ?? a.booked)).slice(0, 40);
    return { days: next, shops, products, since: start };
  }
  private async targetView(me: StaffCtx, month: string) {
    const scope = me.scope(), now = today(), first = `${month}-01`, last = DateTime.fromISO(first).endOf('month').toISODate()!, prev = DateTime.fromISO(first).minus({ months: 1 }), lastYear = DateTime.fromISO(first).minus({ years: 1 });
    const sales = (a: string, b: string) => this.db.query(`SELECT o."restaurantId" id, COALESCE(sum(${NET}) FILTER (WHERE o.status='COMPLETED'),0)::bigint sales, count(*) FILTER (WHERE o.status='COMPLETED')::int orders, count(*) FILTER (WHERE o.status IN ('REJECTED','CANCELLED'))::int lost, count(*)::int total FROM orders o JOIN restaurants r ON r.id=o."restaurantId" WHERE ${IN} AND o.status<>'SUBMITTED' AND ${LOCAL} BETWEEN $2::date AND $3::date GROUP BY 1`, [scope, a, b]);
    const [shops, targets, cur, before, year, series, ratings] = await Promise.all([
      this.db.manager.find(Restaurant, { order: { sortOrder: 'ASC' } }), this.db.manager.findBy(SalesTarget, { month }), sales(first, last), sales(prev.toISODate()!, prev.endOf('month').toISODate()!), sales(lastYear.toISODate()!, lastYear.endOf('month').toISODate()!), month === now.slice(0, 7) ? shopSeries(this.db, scope) : [],
      this.db.query(`SELECT t."restaurantId" id, avg(t.rating)::float rating FROM tickets t WHERE t.rating IS NOT NULL AND (t."createdAt" AT TIME ZONE '${ZONE}')::date BETWEEN $1::date AND $2::date GROUP BY 1`, [first, last]),
    ]);
    const get = (xs: any[], id: string) => xs.find((x) => x.id === id), items = shops.filter((r) => !scope || scope.includes(r.id)).map((r) => {
      const c = get(cur, r.id), done = Number(c?.sales ?? 0), target = targets.find((x) => x.restaurantId === r.id)?.amount ?? null, s = series.find((x) => x.id === r.id); let projected: number | null = null;
      if (s) { const known = shift(now, -1); let sum = [...s.sales].filter(([d]) => d >= first && d < now).reduce((a, [, v]) => a + v, 0), ok = true; const doneToday = s.sales.get(now) ?? 0; for (let d = now; d <= last; d = shift(d, 1)) { const f = forecast(s.sales, d, s.start, known); if (f == null) { ok = false; break; } sum += d === now ? Math.max(f, doneToday) : f; } if (ok) projected = Math.round(sum); }
      return { id: r.id, name: r.name.fr, target, sales: done, orders: c?.orders ?? 0, basket: c?.orders ? Math.round(done / c.orders) : 0, lost: c?.total ? c.lost / c.total : null, projected, previous: Number(get(before, r.id)?.sales ?? 0), lastYear: Number(get(year, r.id)?.sales ?? 0), rating: get(ratings, r.id)?.rating ?? null };
    });
    const dayOf = month === now.slice(0, 7) ? Number(now.slice(8)) : month < now.slice(0, 7) ? Number(last.slice(8)) : 0;
    return { month, elapsed: dayOf / Number(last.slice(8)), daysLeft: Number(last.slice(8)) - dayOf, items, editable: me.can('targets.manage') };
  }
  @Get('targets') @Staff('reports.read') async targets(@Me() me: StaffCtx, @Query('month') month?: string) { if (month && !MONTH.test(month)) throw bad('INVALID_DATE', 'Mois invalide.'); return this.targetView(me, month ?? today().slice(0, 7)); }
  @Put('targets') @Staff('targets.manage') async saveTargets(@Me() me: StaffCtx, @Body() d: TargetsDto) {
    await this.db.transaction(async (em) => {
      const before = await em.findBy(SalesTarget, { month: d.month });
      for (const x of d.items) if (x.amount == null) await em.delete(SalesTarget, { month: d.month, restaurantId: x.restaurantId }); else await em.upsert(SalesTarget, { month: d.month, restaurantId: x.restaurantId, amount: x.amount }, ['restaurantId', 'month']);
      await audit(em, me.actor, 'targets.update', 'targets', null, null, before.map(({ restaurantId, amount }) => ({ restaurantId, amount })), d);
    });
    return this.targetView(me, d.month);
  }
  @Get('alerts') @Staff('targets.manage') async alerts() { return { email: ((await this.db.manager.findOneBy(SiteSetting, { key: 'alerts' }))?.value as any)?.email ?? null }; }
  @Put('alerts') @Staff('targets.manage') async saveAlerts(@Me() me: StaffCtx, @Body() d: AlertsDto) { const value = { email: d.email || null }; await this.db.manager.save(SiteSetting, { key: 'alerts', value }); await audit(this.db.manager, me.actor, 'alerts.update', 'setting', null, null, null, value); return value; }
}

@ApiTags('Catalogue')
@Controller('api/v1/suggestions')
export class SuggestionsController {
  constructor(private db: DataSource) {}
  /** Produits commandés avec ceux du panier, dans au moins deux commandes de la boutique sur six mois. */
  @Get() async get(@Query('restaurantId') shop?: string, @Query('ids') ids?: string) {
    const U = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i, list = String(ids ?? '').split(',').filter((x) => U.test(x)).slice(0, 30); if (typeof shop !== 'string' || !U.test(shop) || !list.length) return [];
    return (await this.db.query(`SELECT b."productId" id FROM orders o JOIN order_items a ON a."orderId"=o.id AND a."productId"=ANY($2::uuid[]) JOIN order_items b ON b."orderId"=o.id AND NOT b."productId"=ANY($2::uuid[]) WHERE o."restaurantId"=$1 AND o.status='COMPLETED' AND o."createdAt">now()-interval '180 days' GROUP BY 1 HAVING count(DISTINCT o.id)>=2 ORDER BY count(DISTINCT o.id) DESC, 1 LIMIT 8`, [shop, list])).map((x: any) => x.id);
  }
}
