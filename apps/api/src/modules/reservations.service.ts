import { Injectable } from '@nestjs/common';
import { DateTime } from 'luxon';
import { randomBytes } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { config } from '../config';
import { bad, conflict, notFound } from '../common/errors';
import { audit, lock, notifyOps } from '../common/events';
import { Customer, Reservation, ReservationEvent, ReservationStatus as R, Restaurant, Service } from '../entities';
import { findSlot, peakCovers } from './availability';
import { notify } from './notify';

export const RES_TRANSITIONS: Record<R, R[]> = {
  PENDING: [R.CONFIRMED, R.REJECTED, R.CANCELLED_BY_CUSTOMER, R.CANCELLED_BY_RESTAURANT],
  CONFIRMED: [R.COMPLETED, R.NO_SHOW, R.CANCELLED_BY_CUSTOMER, R.CANCELLED_BY_RESTAURANT],
  REJECTED: [], CANCELLED_BY_CUSTOMER: [], CANCELLED_BY_RESTAURANT: [], COMPLETED: [], NO_SHOW: [],
};
export type ReservationInput = { restaurantId: string; startsAt: string; partySize: number; contactName: string; contactPhone: string; contactEmail?: string; comment?: string; locale?: string };
const KEY: Partial<Record<R, string>> = { CONFIRMED: 'confirmed', REJECTED: 'rejected', CANCELLED_BY_CUSTOMER: 'cancelled', CANCELLED_BY_RESTAURANT: 'cancelled' };

@Injectable()
export class ReservationsService {
  constructor(private db: DataSource) {}
  private tell(em: EntityManager, x: Reservation, r: Restaurant, key: string, message = '') {
    const date = DateTime.fromJSDate(x.startsAt, { zone: r.timezone }).toFormat('dd/MM/yyyy HH:mm');
    return notify(em, { email: x.contactEmail, phone: x.contactPhone, locale: x.locale }, `reservation.${key}`,
      { number: x.number, name: x.contactName, party: x.partySize, date, restaurant: (r.name as any)[x.locale] || r.name.fr, message, url: `${config.publicUrl}/${x.locale}/reservation/${x.id}?t=${x.trackingToken}` }, 'reservation', x.id);
  }
  create(d: ReservationInput, customer: Customer | null) {
    return this.db.transaction(async (em) => {
      const r = await em.findOneBy(Restaurant, { id: d.restaurantId, status: 'ACTIVE' });
      if (!r) throw notFound('Restaurant');
      if (!r.settings.reservationsEnabled) throw bad('RESERVATIONS_CLOSED', 'Ce restaurant ne prend pas de réservation en ligne.');
      if (d.partySize > r.settings.resMaxParty) throw bad('PARTY_TOO_LARGE', `Au-delà de ${r.settings.resMaxParty} personnes, contactez directement le restaurant.`);
      const start = new Date(d.startsAt);
      const slot = await findSlot(em, r, Service.RESERVATION, start, d.partySize);
      if (!slot?.available) throw conflict('SLOT_UNAVAILABLE', 'Ce créneau n’est pas disponible.');
      const dup = await em.findOneBy(Reservation, { restaurantId: r.id, contactPhone: d.contactPhone, startsAt: start, status: R.PENDING });
      if (dup) throw conflict('DUPLICATE_REQUEST', 'Une demande identique est déjà en attente pour ce créneau.');
      const [{ n }] = await em.query(`SELECT nextval('reservation_number_seq') n`);
      const x = await em.save(Reservation, em.create(Reservation, {
        number: `RES-${r.code}-${String(n).padStart(6, '0')}`, restaurantId: r.id, customerId: customer?.id ?? null, startsAt: start,
        endsAt: new Date(+start + r.settings.resDurationMinutes * 60000), partySize: d.partySize, status: R.PENDING, contactName: d.contactName, contactPhone: d.contactPhone,
        contactEmail: d.contactEmail ?? customer?.email ?? null, comment: d.comment ?? null, locale: d.locale ?? 'fr', trackingToken: randomBytes(18).toString('base64url'),
      }));
      await em.insert(ReservationEvent, { reservationId: x.id, actor: 'client', fromStatus: null, toStatus: R.PENDING });
      await this.tell(em, x, r, 'received');
      if (r.email) await notify(em, { email: r.email }, 'staff.reservation', { number: x.number, name: x.contactName, phone: x.contactPhone, party: x.partySize, date: DateTime.fromJSDate(start, { zone: r.timezone }).toFormat('dd/MM/yyyy HH:mm'), restaurant: r.name.fr }, 'reservation', x.id);
      await notifyOps(em, { kind: 'reservation', action: 'new', restaurantId: r.id, id: x.id, number: x.number, status: R.PENDING });
      return x;
    });
  }
  private async load(em: EntityManager, id: string) {
    const pre = await em.findOneBy(Reservation, { id });
    if (!pre) throw notFound('Réservation');
    await lock(em, `reservation:${pre.restaurantId}`); // sérialise les confirmations d'un restaurant
    return { x: (await em.findOne(Reservation, { where: { id }, lock: { mode: 'pessimistic_write' } }))!, r: await em.findOneByOrFail(Restaurant, { id: pre.restaurantId }) };
  }
  private async assertCapacity(em: EntityManager, x: Reservation, r: Restaurant) {
    const peak = await peakCovers(em, r.id, x.startsAt, x.endsAt, x.id);
    if (peak + x.partySize > r.settings.resCapacity) throw conflict('CAPACITY_EXCEEDED', `Capacité dépassée : ${peak} couverts déjà confirmés sur ${r.settings.resCapacity}.`);
  }
  transition(id: string, to: R, by: { actor: string; reason?: string; message?: string; check: (x: Reservation) => void }) {
    return this.db.transaction(async (em) => {
      const { x, r } = await this.load(em, id);
      by.check(x);
      const from = x.status;
      if (!RES_TRANSITIONS[from].includes(to)) throw conflict('INVALID_TRANSITION', `Transition ${from} → ${to} non autorisée.`);
      if (to === R.CONFIRMED) await this.assertCapacity(em, x, r);
      if (to === R.CANCELLED_BY_CUSTOMER && x.startsAt <= new Date()) throw conflict('TOO_LATE', 'Cette réservation est passée.');
      x.status = to; if (by.message) x.customerMessage = by.message; if (by.reason) x.internalNote = by.reason;
      await em.save(x);
      await em.insert(ReservationEvent, { reservationId: x.id, actor: by.actor, fromStatus: from, toStatus: to, reason: by.reason ?? by.message ?? null });
      await audit(em, by.actor, `reservation.${to}`, 'reservation', x.id, r.id, { status: from }, { status: to });
      if (KEY[to]) await this.tell(em, x, r, KEY[to]!, by.message);
      await notifyOps(em, { kind: 'reservation', action: 'status', restaurantId: r.id, id: x.id, number: x.number, status: to });
      return x;
    });
  }
  modify(id: string, d: { startsAt?: string; partySize?: number; internalNote?: string; message?: string }, actor: string, check: (x: Reservation) => void) {
    return this.db.transaction(async (em) => {
      const { x, r } = await this.load(em, id);
      check(x);
      if (x.status !== R.PENDING && x.status !== R.CONFIRMED) throw conflict('INVALID_TRANSITION', 'Cette réservation est close.');
      const before = { startsAt: x.startsAt, partySize: x.partySize, internalNote: x.internalNote };
      if (d.startsAt) { x.startsAt = new Date(d.startsAt); x.endsAt = new Date(+x.startsAt + r.settings.resDurationMinutes * 60000); }
      if (d.partySize) x.partySize = d.partySize;
      if (d.internalNote !== undefined) x.internalNote = d.internalNote;
      const visible = +x.startsAt !== +before.startsAt || x.partySize !== before.partySize;
      if (visible && x.status === R.CONFIRMED) await this.assertCapacity(em, x, r);
      await em.save(x);
      const after = { startsAt: x.startsAt, partySize: x.partySize, internalNote: x.internalNote };
      await em.insert(ReservationEvent, { reservationId: x.id, actor, fromStatus: x.status, toStatus: x.status, reason: 'Modification', changes: { before, after } as any });
      await audit(em, actor, 'reservation.update', 'reservation', x.id, r.id, before, after);
      if (visible) await this.tell(em, x, r, 'updated', d.message);
      await notifyOps(em, { kind: 'reservation', action: 'update', restaurantId: r.id, id: x.id, number: x.number, status: x.status });
      return x;
    });
  }
}
