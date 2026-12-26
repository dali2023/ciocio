import { DateTime } from 'luxon';
import { EntityManager } from 'typeorm';
import { bad } from '../common/errors';
import { Restaurant, RestaurantClosure, RestaurantHours, Service } from '../entities';

type Window = { start: DateTime; end: DateTime };

/** Plages ouvertes dont le service débute au jour local donné, fermetures déduites. */
export async function windows(em: EntityManager, r: Restaurant, service: Service, date: string): Promise<Window[]> {
  const day = DateTime.fromISO(date, { zone: r.timezone }).startOf('day');
  if (!day.isValid) throw bad('INVALID_DATE', 'Date invalide.');
  const hours = await em.find(RestaurantHours, { where: { restaurantId: r.id, service, weekday: day.weekday }, order: { open: 'ASC' } });
  let out: Window[] = hours.map((h) => {
    const at = (t: string) => { const [hour, minute] = t.split(':').map(Number); return day.set({ hour, minute }); };
    const start = at(h.open); let end = at(h.close);
    if (end <= start) end = end.plus({ days: 1 });
    return { start, end };
  });
  const closures = await em.createQueryBuilder(RestaurantClosure, 'c')
    .where('c."restaurantId" = :id AND (c.service IS NULL OR c.service = :service OR c.service = :open) AND c."endsAt" > :a AND c."startsAt" < :b',
      { id: r.id, service, open: Service.OPENING, a: day.toJSDate(), b: day.plus({ days: 2 }).toJSDate() }).getMany();
  for (const c of closures) {
    const a = DateTime.fromJSDate(c.startsAt, { zone: r.timezone }), b = DateTime.fromJSDate(c.endsAt, { zone: r.timezone });
    out = out.flatMap((w) => (b <= w.start || a >= w.end ? [w] : [{ start: w.start, end: a }, { start: b, end: w.end }].filter((x) => x.end > x.start)));
  }
  return out;
}

export async function isOpenNow(em: EntityManager, r: Restaurant) {
  const now = DateTime.now().setZone(r.timezone);
  const ws = [...(await windows(em, r, Service.OPENING, now.minus({ days: 1 }).toISODate()!)), ...(await windows(em, r, Service.OPENING, now.toISODate()!))];
  return ws.some((w) => w.start <= now && now < w.end);
}

export type Slot = { start: string; label: string; remaining: number; available: boolean };

const rules = (r: Restaurant, s: Service, prep = 0) => s === Service.RESERVATION
  ? { step: r.settings.resSlotMinutes, lead: r.settings.resMinLeadMinutes, maxDays: r.settings.resMaxDays, enabled: r.settings.reservationsEnabled }
  : { step: r.settings.slotMinutes, lead: Math.max(prep, r.settings.prepMinutes), maxDays: r.settings.orderMaxDays, enabled: s === Service.PICKUP ? r.settings.pickupEnabled : r.settings.deliveryEnabled };

/** Commandes actives par créneau. La capacité est partagée entre retrait et livraison (même cuisine). */
async function orderLoad(em: EntityManager, id: string, from: Date, to: Date) {
  const rows: { t: Date; n: string }[] = await em.query(
    `SELECT "slotStart" t, count(*) n FROM orders WHERE "restaurantId"=$1 AND "slotStart" >= $2 AND "slotStart" < $3 AND status NOT IN ('REJECTED','CANCELLED') GROUP BY 1`, [id, from, to]);
  return new Map(rows.map((x) => [+x.t, Number(x.n)]));
}

/** Pic de couverts confirmés pendant [start, end[. */
export async function peakCovers(em: EntityManager, restaurantId: string, start: Date, end: Date, excludeId?: string) {
  const rows: { s: Date; e: Date; n: number }[] = await em.query(
    `SELECT "startsAt" s, "endsAt" e, "partySize" n FROM reservations WHERE "restaurantId"=$1 AND status='CONFIRMED' AND "startsAt" < $3 AND "endsAt" > $2 AND id <> $4`,
    [restaurantId, start, end, excludeId ?? '00000000-0000-0000-0000-000000000000']);
  const points = [+start, ...rows.map((x) => +x.s).filter((t) => t > +start)];
  return Math.max(0, ...points.map((t) => rows.filter((x) => +x.s <= t && +x.e > t).reduce((a, x) => a + x.n, 0)));
}

export async function slots(em: EntityManager, r: Restaurant, service: Service, date: string, party = 1, prep = 0): Promise<Slot[]> {
  const k = rules(r, service, prep);
  if (!k.enabled) return [];
  const now = DateTime.now().setZone(r.timezone);
  const earliest = now.plus({ minutes: k.lead }), latest = now.plus({ days: k.maxDays }).endOf('day');
  const ws = await windows(em, r, service, date);
  if (!ws.length) return [];
  const load = service === Service.RESERVATION ? null : await orderLoad(em, r.id, ws[0].start.toJSDate(), ws[ws.length - 1].end.toJSDate());
  const out: Slot[] = [];
  for (const w of ws)
    for (let t = w.start; t < w.end; t = t.plus({ minutes: k.step })) {
      if (t < earliest || t > latest) continue;
      const remaining = load
        ? r.settings.ordersPerSlot - (load.get(+t) ?? 0)
        : r.settings.resCapacity - (await peakCovers(em, r.id, t.toJSDate(), t.plus({ minutes: r.settings.resDurationMinutes }).toJSDate()));
      out.push({ start: t.toUTC().toISO()!, label: t.toFormat('HH:mm'), remaining: Math.max(0, remaining), available: remaining >= (load ? 1 : party) });
    }
  return out;
}

/** Retrouve un créneau par son instant (y compris après minuit pour un service débuté la veille). */
export async function findSlot(em: EntityManager, r: Restaurant, service: Service, start: Date, party = 1, prep = 0) {
  const day = DateTime.fromJSDate(start, { zone: r.timezone });
  for (const d of [day, day.minus({ days: 1 })]) {
    const s = (await slots(em, r, service, d.toISODate()!, party, prep)).find((x) => +new Date(x.start) === +start);
    if (s) return s;
  }
  return null;
}
/** Premier créneau du service en cours (commande « dès que possible »). */
export async function asapSlot(em: EntityManager, r: Restaurant, service: Service, prep = 0) {
  const now = DateTime.now().setZone(r.timezone);
  for (const d of [now.minus({ days: 1 }), now]) {
    const ws = await windows(em, r, service, d.toISODate()!);
    const w = ws.find((x) => x.start <= now && now < x.end);
    if (!w) continue;
    const s = (await slots(em, r, service, d.toISODate()!, 1, prep)).find((x) => x.available && new Date(x.start) < w.end.toJSDate());
    if (s) return s;
  }
  return null;
}
