import 'reflect-metadata';
import { DataSource, In } from 'typeorm';
import { config } from './config';
import { dataSource } from './data-source';
import { LoyaltyAccount, LoyaltyType, Notification, OrderStatus, OutboxEvent, Ticket } from './entities';
import { dailyAlert } from './modules/insights';
import { advanceJourneys, enrolCustomers } from './modules/journeys';
import { move } from './modules/loyalty';
import { createMailer, deliver, isPermanent } from './modules/mail';
import { OrdersService } from './modules/orders.service';
import { alertLate } from './modules/support';

const log = (o: object) => console.log(JSON.stringify({ time: new Date().toISOString(), ...o }));
const MAX = 6, backoff = (n: number) => new Date(Date.now() + Math.min(3600, 15 * 2 ** n) * 1000);
const defaultMailer = createMailer();

/** Adaptateur d'intégration : remplacer par le connecteur POS retenu après audit (hors V1). */
export interface IntegrationAdapter { publish(e: OutboxEvent): Promise<void> }
const integration: IntegrationAdapter = { async publish(e) { log({ job: 'outbox', type: e.type, id: e.id }); } };

async function send(ds: DataSource, n: Notification, mailer: typeof defaultMailer): Promise<'SENT' | 'SKIPPED'> {
  if (n.channel === 'EMAIL') {
    if (!mailer) return 'SKIPPED';
    // Répondre à un message du formulaire écrit directement au visiteur.
    const from = n.template === 'contact' && n.entityId ? await ds.manager.findOneBy(Ticket, { id: n.entityId }) : null;
    await deliver(mailer, n.recipient, n, from?.email);
    return 'SENT';
  }
  if (!config.smsWebhookUrl) return 'SKIPPED';
  const r = await fetch(config.smsWebhookUrl, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${config.smsWebhookToken}` }, body: JSON.stringify({ id: n.id, to: n.recipient, text: n.body }), signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`SMS HTTP ${r.status}`);
  return 'SENT';
}
/** Réserve un lot : le report de nextAttemptAt évite tout double traitement entre workers. */
async function claim<T extends { id: string; attempts: number }>(ds: DataSource, E: any, table: string): Promise<T[]> {
  const res = await ds.query(`UPDATE ${table} SET attempts=attempts+1, "nextAttemptAt"=now()+interval '2 minutes' WHERE id IN (SELECT id FROM ${table} WHERE status='PENDING' AND "nextAttemptAt"<=now() ORDER BY "createdAt" LIMIT 20 FOR UPDATE SKIP LOCKED) RETURNING id`);
  const ids = res[0].map((x: any) => x.id); return ids.length ? ds.manager.find(E, { where: { id: In(ids) }, order: { createdAt: 'ASC' } as any }) as any : [];
}
export async function tick(ds: DataSource, mailer = defaultMailer) {
  for (const n of await claim<Notification>(ds, Notification, 'notifications')) {
    const mask = n.template === 'otp' ? { body: '[code masqué]' } : {};
    if (n.template === 'otp' && Date.now() - n.createdAt.getTime() > 600_000) { await ds.manager.update(Notification, n.id, { status: 'DEAD', error: 'Code expiré avant l’envoi', ...mask }); continue; }
    try {
      const status = await send(ds, n, mailer);
      await ds.manager.update(Notification, n.id, { status, error: status === 'SKIPPED' ? 'Canal non configuré' : null, ...mask });
    } catch (e: any) {
      const dead = n.attempts >= MAX || isPermanent(e); log({ level: 'error', job: 'notification', id: n.id, attempts: n.attempts, dead, error: e.message });
      await ds.manager.update(Notification, n.id, { status: dead ? 'DEAD' : 'PENDING', error: String(e.message).slice(0, 500), nextAttemptAt: backoff(n.attempts), ...(dead ? mask : {}) });
    }
  }
  for (const e of await claim<OutboxEvent>(ds, OutboxEvent, 'outbox_events')) {
    try { await integration.publish(e); await ds.manager.update(OutboxEvent, e.id, { status: 'DONE', error: null }); }
    catch (x: any) { await ds.manager.update(OutboxEvent, e.id, { status: e.attempts >= MAX ? 'DEAD' : 'PENDING', error: String(x.message).slice(0, 500), nextAttemptAt: backoff(e.attempts) }); }
  }
}
export async function housekeeping(ds: DataSource) {
  const orders = new OrdersService(ds);
  const stale: { id: string }[] = await ds.query(`SELECT id FROM orders WHERE status='SUBMITTED' AND "createdAt" < now() - make_interval(mins => $1) LIMIT 100`, [config.unpaidOrderMinutes]);
  for (const { id } of stale) await orders.transition(id, OrderStatus.CANCELLED, { actor: 'système', reason: 'Paiement non reçu dans le délai imparti' }).catch((e) => log({ level: 'warn', job: 'expire-order', id, error: e.message }));
  const expired: { id: string }[] = await ds.query(`SELECT a.id FROM loyalty_accounts a JOIN loyalty_programs p ON p."restaurantId"=a."restaurantId" WHERE a.balance>0 AND p."expiryDays" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM loyalty_transactions t WHERE t."accountId"=a.id AND t."createdAt" > now() - make_interval(days => p."expiryDays")) LIMIT 200`);
  for (const { id } of expired) await ds.transaction(async (em) => {
    const a = await em.findOneOrFail(LoyaltyAccount, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (a.balance > 0) await move(em, a.customerId, a.restaurantId, { type: LoyaltyType.EXPIRE, points: -a.balance, reference: `expire:${new Date().toISOString().slice(0, 10)}`, actor: 'système', reason: 'Expiration des points' });
  });
  // Un module en défaut ne doit pas arrêter les suivants.
  for (const [job, f] of [['tickets', () => alertLate(ds.manager)], ['journeys', async () => { await enrolCustomers(ds); await advanceJourneys(ds); }], ['alerts', () => dailyAlert(ds)]] as const) await f().catch((e: any) => log({ level: 'error', job, error: e.message }));
  await ds.query(`DELETE FROM sessions WHERE "expiresAt" < now() - interval '7 days'`);
  await ds.query(`DELETE FROM otp_codes WHERE "expiresAt" < now() - interval '1 day'`);
}
async function run() {
  const ds = await dataSource.initialize(); let stop = false, last = 0;
  for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { stop = true; });
  log({ job: 'worker', msg: 'démarré', email: !!defaultMailer, sms: !!config.smsWebhookUrl });
  while (!stop) {
    try { await tick(ds); if (Date.now() - last > 60_000) { last = Date.now(); await housekeeping(ds); } } catch (e: any) { log({ level: 'error', job: 'worker', error: e.message }); }
    await new Promise((r) => setTimeout(r, 2000));
  }
  await ds.destroy();
}
if (require.main === module) run().catch((e) => { console.error(e); process.exit(1); });
