import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { config } from '../config';
import { AppError, bad, conflict, notFound } from '../common/errors';
import { emitDomain, lock, notifyOps } from '../common/events';
import { CouponRedemption, Customer, Fulfillment, LoyaltyType, Order, OrderEvent, OrderItem, OrderStatus as S, Payment, PaymentMethod, PaymentStatus as P, PaymentWebhook, Refund, Restaurant, Service } from '../entities';
import { asapSlot, findSlot } from './availability';
import { creditOrder, move, restoreRedeemed, reverseEarned } from './loyalty';
import { money, notify } from './notify';
import { CartDto, quote } from './pricing';
import { onlinePaymentAvailable, provider, WebhookEvent } from './providers';

export const TRANSITIONS: Record<S, S[]> = {
  SUBMITTED: [S.PENDING_ACCEPTANCE, S.CANCELLED], PENDING_ACCEPTANCE: [S.ACCEPTED, S.REJECTED, S.CANCELLED], ACCEPTED: [S.PREPARING, S.CANCELLED],
  PREPARING: [S.READY_FOR_PICKUP, S.OUT_FOR_DELIVERY, S.CANCELLED], READY_FOR_PICKUP: [S.COMPLETED, S.CANCELLED], OUT_FOR_DELIVERY: [S.COMPLETED, S.CANCELLED],
  COMPLETED: [], REJECTED: [], CANCELLED: [],
};
export function canTransition(from: S, to: S, f: Fulfillment) {
  if (to === S.READY_FOR_PICKUP && f !== Fulfillment.PICKUP) return false;
  if (to === S.OUT_FOR_DELIVERY && f !== Fulfillment.DELIVERY) return false;
  return TRANSITIONS[from].includes(to);
}
export type OrderInput = CartDto & { slotStart?: string; paymentMethod: PaymentMethod; contactName: string; contactPhone: string; contactEmail?: string; note?: string; locale?: string; expectedTotal: number };
const trackUrl = (o: Order) => `${config.publicUrl}/${o.locale}/commande/${o.id}?t=${o.trackingToken}`;

@Injectable()
export class OrdersService {
  constructor(private db: DataSource) {}

  async create(input: OrderInput, customer: Customer | null, key: string) {
    const requestHash = createHash('sha256').update(JSON.stringify([customer?.id ?? null, input])).digest('hex');
    const replay = async () => {
      const o = await this.db.manager.findOneBy(Order, { idempotencyKey: key });
      if (o && o.requestHash !== requestHash) throw conflict('IDEMPOTENCY_MISMATCH', 'Cette clé d’idempotence a déjà servi pour une autre commande.');
      return o;
    };
    const previous = await replay();
    if (previous) return previous;
    try {
      return await this.db.transaction((em) => this.place(em, input, customer, key, requestHash));
    } catch (e: any) {
      if (e?.driverError?.code === '23505') { const o = await replay(); if (o) return o; }
      throw e;
    }
  }

  private async place(em: EntityManager, input: OrderInput, customer: Customer | null, key: string, requestHash: string) {
    await lock(em, `order:${input.restaurantId}`); // sérialise capacité des créneaux et double soumission
    if (await em.existsBy(Order, { idempotencyKey: key })) throw Object.assign(new Error('replay'), { driverError: { code: '23505' } });
    const r = await em.findOneBy(Restaurant, { id: input.restaurantId });
    if (!r) throw notFound('Restaurant');
    if (!customer && !r.settings.guestCheckout) throw new AppError(401, 'UNAUTHENTICATED', 'Connectez-vous pour commander.');
    const delivery = input.fulfillment === Fulfillment.DELIVERY;
    if (delivery && !input.address) throw bad('ADDRESS_REQUIRED', 'L’adresse de livraison est obligatoire.');
    const online = input.paymentMethod === PaymentMethod.ONLINE;
    if (online ? !(r.settings.payOnline && onlinePaymentAvailable()) : !r.settings.payOnReceipt) throw bad('PAYMENT_METHOD_UNAVAILABLE', 'Ce moyen de paiement n’est pas proposé.');
    const q = await quote(em, r, input, customer, input.contactPhone);
    if (q.issues.length) throw bad('CART_INVALID', q.issues[0].message, q.issues);
    if (q.total !== input.expectedTotal) throw conflict('TOTAL_CHANGED', 'Les prix ont changé. Vérifiez le nouveau total avant de confirmer.', { total: q.total });
    const service = delivery ? Service.DELIVERY : Service.PICKUP;
    const slot = input.slotStart ? await findSlot(em, r, service, new Date(input.slotStart), 1, q.prepMinutes) : await asapSlot(em, r, service, q.prepMinutes);
    if (!slot?.available) throw conflict('SLOT_UNAVAILABLE', input.slotStart ? 'Ce créneau n’est plus disponible.' : 'Aucun créneau immédiat : choisissez un horaire.');

    const [{ n }] = await em.query(`SELECT nextval('order_number_seq') n`);
    const status = online ? S.SUBMITTED : S.PENDING_ACCEPTANCE;
    const o = await em.save(Order, em.create(Order, {
      number: `CC-${r.code}-${String(n).padStart(6, '0')}`, restaurantId: r.id, customerId: customer?.id ?? null, fulfillment: input.fulfillment, status,
      paymentMethod: input.paymentMethod, paymentStatus: online ? P.INITIATED : P.PENDING, contactName: input.contactName, contactPhone: input.contactPhone, contactEmail: input.contactEmail ?? customer?.email ?? null,
      locale: input.locale ?? 'fr', address: delivery ? (({ line, sector, details, lat, lng }) => ({ line, sector, details, lat, lng }))(input.address!) : null, deliveryZoneId: q.zone?.id ?? null, asap: !input.slotStart, slotStart: new Date(slot.start), note: input.note ?? null,
      subtotal: q.subtotal, deliveryFee: q.deliveryFee, discount: q.discount, total: q.total, discountSnapshot: q.discountSnapshot,
      handoverCode: String(randomInt(1000, 10000)), trackingToken: randomBytes(18).toString('base64url'), idempotencyKey: key, requestHash,
    }));
    await em.insert(OrderItem, q.lines.map((l) => ({ orderId: o.id, productId: l.productId, product: { sku: l.sku, name: l.name, image: l.image, basePrice: l.basePrice }, options: l.options, quantity: l.quantity, unitPrice: l.unitPrice, total: l.total, note: l.note ?? null })) as any);
    await em.insert(Payment, { orderId: o.id, provider: online ? config.paymentProvider : 'on_receipt', amount: q.total, status: o.paymentStatus });
    if (q.coupon) await em.insert(CouponRedemption, { couponId: q.coupon.id, orderId: o.id, customerId: customer?.id ?? null, phone: input.contactPhone });
    if (q.reward) await move(em, customer!.id, r.id, { type: LoyaltyType.REDEEM, points: -q.reward.points, reference: `redeem:${o.id}`, orderId: o.id, actor: 'client', reason: q.reward.name.fr });
    await em.insert(OrderEvent, { orderId: o.id, actor: 'client', fromStatus: null, toStatus: S.SUBMITTED });
    await emitDomain(em, 'OrderCreated', r.id, { orderId: o.id, number: o.number, total: o.total });
    if (!online) await this.submitted(em, o, r);
    return o;
  }
  private async submitted(em: EntityManager, o: Order, r: Restaurant) {
    await em.insert(OrderEvent, { orderId: o.id, actor: 'système', fromStatus: S.SUBMITTED, toStatus: S.PENDING_ACCEPTANCE });
    await this.tell(em, o, r, 'order.PENDING_ACCEPTANCE');
    if (r.email) await notify(em, { email: r.email }, 'staff.order', { number: o.number, name: o.contactName, total: money(o.total), restaurant: r.name.fr }, 'order', o.id);
    await notifyOps(em, { kind: 'order', action: 'new', restaurantId: r.id, id: o.id, number: o.number, status: S.PENDING_ACCEPTANCE });
  }
  private tell(em: EntityManager, o: Order, r: Restaurant, template: string, message = '') {
    const name = (r.name as any)[o.locale] || r.name.fr;
    return notify(em, { email: o.contactEmail, phone: o.contactPhone, locale: o.locale }, template, { number: o.number, name: o.contactName, total: money(o.total), restaurant: name, url: trackUrl(o), code: o.handoverCode, message }, 'order', o.id);
  }
  lockOrder(em: EntityManager, id: string) { return em.findOne(Order, { where: { id }, lock: { mode: 'pessimistic_write' } }); }

  async transition(id: string, to: S, by: { actor: string; reason?: string; code?: string; check?: (o: Order) => void; customer?: boolean }) {
    return this.db.transaction(async (em) => {
      const o = await this.lockOrder(em, id);
      if (!o) throw notFound('Commande');
      by.check?.(o);
      const r = await em.findOneByOrFail(Restaurant, { id: o.restaurantId });
      if (by.customer && !(o.status === S.SUBMITTED || o.status === S.PENDING_ACCEPTANCE || (o.status === S.ACCEPTED && r.settings.customerCancelUntil === 'ACCEPTED')))
        throw conflict('CANCEL_FORBIDDEN', 'Cette commande ne peut plus être annulée en ligne. Contactez le restaurant.');
      await this.apply(em, o, r, to, by);
      return o;
    });
  }
  private async apply(em: EntityManager, o: Order, r: Restaurant, to: S, by: { actor: string; reason?: string; code?: string }) {
    const from = o.status;
    if (!canTransition(from, to, o.fulfillment)) throw conflict('INVALID_TRANSITION', `Transition ${from} → ${to} non autorisée.`);
    if (to === S.PENDING_ACCEPTANCE && o.paymentStatus !== P.CAPTURED) throw conflict('PAYMENT_REQUIRED', 'Le paiement en ligne n’est pas confirmé.');
    if (to === S.REJECTED && !by.reason) throw bad('REASON_REQUIRED', 'Un motif de refus est obligatoire.');
    if (to === S.COMPLETED && (o.fulfillment === Fulfillment.PICKUP ? r.settings.requirePickupCode : r.settings.requireDeliveryCode) && by.code !== o.handoverCode)
      throw bad('BAD_CODE', 'Code de remise incorrect.');
    o.status = to;
    if (to === S.READY_FOR_PICKUP) o.readyAt = new Date();
    if (to === S.COMPLETED) o.completedAt = new Date();
    const p = await em.findOneByOrFail(Payment, { orderId: o.id });
    if (to === S.COMPLETED && o.paymentMethod === PaymentMethod.ON_RECEIPT) { p.status = o.paymentStatus = P.CAPTURED; p.capturedAt = new Date(); await em.save(p); }
    if (to === S.REJECTED || to === S.CANCELLED) {
      await em.update(CouponRedemption, { orderId: o.id }, { released: true });
      await restoreRedeemed(em, o);
      if (p.status === P.CAPTURED) await this.requestRefund(em, o, p, by.reason ?? 'Commande annulée', by.actor);
      else { p.status = o.paymentStatus = P.CANCELLED; await em.save(p); }
    }
    await em.save(o);
    await em.insert(OrderEvent, { orderId: o.id, actor: by.actor, fromStatus: from, toStatus: to, reason: by.reason ?? null });
    if (to === S.COMPLETED && o.paymentStatus === P.CAPTURED) await creditOrder(em, o);
    if (to === S.PENDING_ACCEPTANCE) return;
    if (to !== S.PREPARING) await this.tell(em, o, r, `order.${to}`, by.reason);
    const domain = to === S.ACCEPTED ? 'OrderAccepted' : to === S.CANCELLED || to === S.REJECTED ? 'OrderCancelled' : 'OrderStatusChanged';
    await emitDomain(em, domain, r.id, { orderId: o.id, number: o.number, from, to });
    await notifyOps(em, { kind: 'order', action: 'status', restaurantId: r.id, id: o.id, number: o.number, status: to });
  }
  /** Livraison : la cuisine signale que la commande est prête sans changer de statut métier. */
  markReady(id: string, actor: string, check: (o: Order) => void) {
    return this.db.transaction(async (em) => {
      const o = await this.lockOrder(em, id); if (!o) throw notFound('Commande');
      check(o);
      if (o.status !== S.PREPARING || o.fulfillment !== Fulfillment.DELIVERY) throw conflict('INVALID_TRANSITION', 'Cette commande n’est pas en préparation pour livraison.');
      if (!o.readyAt) {
        o.readyAt = new Date(); await em.save(o);
        await em.insert(OrderEvent, { orderId: o.id, actor, fromStatus: o.status, toStatus: o.status, reason: 'Prête pour expédition' });
        await notifyOps(em, { kind: 'order', action: 'ready', restaurantId: o.restaurantId, id: o.id, number: o.number, status: o.status });
      }
      return o;
    });
  }

  // ——— Paiements ———
  async intent(o: Order) {
    if (o.paymentMethod !== PaymentMethod.ONLINE || o.status !== S.SUBMITTED) throw conflict('PAYMENT_CLOSED', 'Cette commande n’attend pas de paiement en ligne.');
    return this.db.transaction(async (em) => {
      const fresh = (await this.lockOrder(em, o.id))!;
      const p = await em.findOneOrFail(Payment, { where: { orderId: o.id }, lock: { mode: 'pessimistic_write' } });
      if (fresh.status !== S.SUBMITTED || p.status === P.CAPTURED) throw conflict('PAYMENT_CLOSED', 'Cette commande n’attend plus de paiement.');
      // Tant que la tentative en cours n'a pas échoué, on la réutilise : jamais deux paiements ouverts.
      if (p.status === P.PENDING && p.redirectUrl) return { redirectUrl: p.redirectUrl };
      const res = await provider(p.provider).createIntent({ paymentId: p.id, orderNumber: o.number, amount: p.amount, currency: p.currency, returnUrl: trackUrl(o) });
      Object.assign(p, { externalRef: res.externalRef, redirectUrl: res.redirectUrl, status: P.PENDING });
      await em.save(p);
      await em.update(Order, o.id, { paymentStatus: P.PENDING });
      return { redirectUrl: res.redirectUrl };
    });
  }
  async webhook(name: string, e: WebhookEvent) {
    return this.db.transaction(async (em) => {
      const seen = await em.createQueryBuilder().insert().into(PaymentWebhook).values({ provider: name, eventId: e.eventId, type: e.type, externalRef: e.externalRef }).orIgnore().returning('id').execute();
      if (!seen.raw.length) return { duplicate: true };
      const ref = await em.findOneBy(Payment, { provider: name, externalRef: e.externalRef });
      if (!ref) throw notFound('Paiement');
      const o = (await this.lockOrder(em, ref.orderId))!; // même ordre de verrouillage que transition()
      const p = await em.findOneOrFail(Payment, { where: { id: ref.id }, lock: { mode: 'pessimistic_write' } });
      const r = await em.findOneByOrFail(Restaurant, { id: o.restaurantId });
      if ([P.CAPTURED, P.REFUND_PENDING, P.REFUNDED].includes(p.status)) return { ignored: true };
      if (e.type === 'failed') {
        if (o.status !== S.SUBMITTED) return { ignored: true };
        p.status = o.paymentStatus = P.FAILED; await em.save([p]); await em.save(o);
        await this.tell(em, o, r, 'payment.failed');
        return { ok: true };
      }
      if (e.amount !== p.amount) throw bad('AMOUNT_MISMATCH', 'Montant du paiement inattendu.');
      p.status = o.paymentStatus = P.CAPTURED; p.capturedAt = new Date(); await em.save(p); await em.save(o);
      if (o.status === S.SUBMITTED) { o.status = S.PENDING_ACCEPTANCE; await em.save(o); await this.submitted(em, o, r); }
      else { await this.requestRefund(em, o, p, 'Paiement reçu après annulation de la commande', 'système'); await em.save(o); }
      return { ok: true };
    });
  }
  private async requestRefund(em: EntityManager, o: Order, p: Payment, reason: string, actor: string) {
    await em.insert(Refund, { paymentId: p.id, amount: p.amount - p.refundedAmount, reason, actor });
    p.status = o.paymentStatus = P.REFUND_PENDING; await em.save(p);
  }
  /** Exécute un remboursement en attente, ou en crée un (total ou partiel). */
  async refund(paymentId: string, d: { amount?: number; reason: string; actor: string }) {
    const refund = await this.db.transaction(async (em) => {
      const p = await em.findOne(Payment, { where: { id: paymentId }, lock: { mode: 'pessimistic_write' } });
      if (!p) throw notFound('Paiement');
      const pending = await em.findOneBy(Refund, { paymentId, status: 'PENDING' });
      if (pending) return pending;
      if (p.status !== P.CAPTURED) throw conflict('NOT_REFUNDABLE', 'Ce paiement n’est pas remboursable.');
      const amount = d.amount ?? p.amount - p.refundedAmount;
      if (amount <= 0 || amount > p.amount - p.refundedAmount) throw bad('BAD_AMOUNT', 'Montant supérieur au solde remboursable.');
      return em.save(Refund, em.create(Refund, { paymentId, amount, reason: d.reason, actor: d.actor }));
    });
    const p0 = await this.db.manager.findOneByOrFail(Payment, { id: paymentId });
    const res = p0.provider === 'on_receipt' ? { providerRef: null } : await provider(p0.provider).refund({ externalRef: p0.externalRef!, amount: refund.amount, idempotencyKey: refund.id });
    return this.db.transaction(async (em) => {
      const o = (await this.lockOrder(em, p0.orderId))!;
      const p = await em.findOneOrFail(Payment, { where: { id: paymentId }, lock: { mode: 'pessimistic_write' } });
      const rf = await em.findOneByOrFail(Refund, { id: refund.id });
      if (rf.status === 'DONE') return p;
      await em.update(Refund, rf.id, { status: 'DONE', providerRef: res.providerRef });
      p.refundedAmount += rf.amount;
      p.status = o.paymentStatus = p.refundedAmount >= p.amount ? P.REFUNDED : P.CAPTURED;
      await em.save(p); await em.save(o);
      await reverseEarned(em, o, rf.id, rf.amount);
      await notify(em, { email: o.contactEmail, phone: o.contactPhone, locale: o.locale }, 'payment.refunded', { number: o.number, total: money(rf.amount) }, 'order', o.id);
      return p;
    });
  }
}
