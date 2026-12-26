import { EntityManager } from 'typeorm';
import { bad } from '../common/errors';
import { Customer, LoyaltyAccount, LoyaltyProgram, LoyaltyTransaction, LoyaltyType, Order, Restaurant } from '../entities';
import { notify } from './notify';

export function earnedPoints(p: Pick<LoyaltyProgram, 'earnPoints' | 'earnPer' | 'rounding' | 'minEligible'>, eligible: number) {
  if (eligible < p.minEligible || p.earnPer <= 0) return 0;
  const n = p.earnPoints * eligible;
  return p.rounding === 'ROUND' ? Math.floor((2 * n + p.earnPer) / (2 * p.earnPer)) : Math.floor(n / p.earnPer);
}

/** Unique point d'écriture du solde. `reference` rend chaque mouvement idempotent. */
export async function move(em: EntityManager, customerId: string, restaurantId: string, m: { type: LoyaltyType; points: number; reference: string; actor: string; orderId?: string; reason?: string; clamp?: boolean }) {
  await em.createQueryBuilder().insert().into(LoyaltyAccount).values({ customerId, restaurantId }).orIgnore().execute();
  const acc = await em.findOneOrFail(LoyaltyAccount, { where: { customerId, restaurantId }, lock: { mode: 'pessimistic_write' } });
  if (await em.findOneBy(LoyaltyTransaction, { accountId: acc.id, reference: m.reference })) return { points: 0, balance: acc.balance };
  let points = m.points;
  if (acc.balance + points < 0) { if (!m.clamp) throw bad('INSUFFICIENT_POINTS', 'Solde de points insuffisant.'); points = -acc.balance; }
  if (!points) return { points: 0, balance: acc.balance };
  await em.insert(LoyaltyTransaction, { accountId: acc.id, type: m.type, points, reference: m.reference, actor: m.actor, orderId: m.orderId ?? null, reason: m.reason ?? null });
  await em.update(LoyaltyAccount, acc.id, { balance: acc.balance + points });
  return { points, balance: acc.balance + points };
}

export async function creditOrder(em: EntityManager, o: Order) {
  if (!o.customerId) return;
  const p = await em.findOneBy(LoyaltyProgram, { restaurantId: o.restaurantId, active: true });
  const points = p ? earnedPoints(p, o.subtotal - o.discount) : 0;
  if (!points) return;
  const res = await move(em, o.customerId, o.restaurantId, { type: LoyaltyType.EARN, points, reference: `earn:${o.id}`, orderId: o.id, actor: 'système' });
  if (!res.points) return;
  const c = await em.findOneByOrFail(Customer, { id: o.customerId }), r = await em.findOneByOrFail(Restaurant, { id: o.restaurantId });
  await notify(em, { email: c.email, locale: o.locale }, 'loyalty.earned', { number: o.number, points: res.points, balance: res.balance, restaurant: r.name.fr }, 'order', o.id);
}
/** Commande refusée/annulée : restitution des points dépensés. */
export async function restoreRedeemed(em: EntityManager, o: Order) {
  if (!o.customerId) return;
  const t = await em.findOneBy(LoyaltyTransaction, { orderId: o.id, type: LoyaltyType.REDEEM });
  if (t) await move(em, o.customerId, o.restaurantId, { type: LoyaltyType.REVERSAL, points: -t.points, reference: `restore:${o.id}`, orderId: o.id, actor: 'système', reason: 'Commande annulée ou refusée' });
}
/** Remboursement : reprise des points au prorata, sans solde négatif. */
export async function reverseEarned(em: EntityManager, o: Order, refundId: string, amount: number) {
  if (!o.customerId) return;
  const t = await em.findOneBy(LoyaltyTransaction, { orderId: o.id, type: LoyaltyType.EARN });
  if (t) await move(em, o.customerId, o.restaurantId, { type: LoyaltyType.REVERSAL, points: -Math.ceil((t.points * amount) / o.total), reference: `refund:${refundId}`, orderId: o.id, actor: 'système', reason: 'Remboursement', clamp: true });
}
