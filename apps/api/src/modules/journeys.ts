import { randomBytes } from 'node:crypto';
import { DateTime } from 'luxon';
import { DataSource, EntityManager } from 'typeorm';
import { config } from '../config';
import { bad } from '../common/errors';
import { CONDITIONS, Coupon, Customer, I18n, Journey, JourneyLog, JourneyRun, JourneyStep, LoyaltyAccount, Notification, Restaurant, Trigger } from '../entities';
import { openTicket } from './support';

const LINK = /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+)$/, ZONE = 'Africa/Tunis';
const cut = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
const l10n = (v: any, n: number): I18n => { const ar = cut(v?.ar, n); return { fr: cut(v?.fr, n), ...(ar ? { ar } : {}) }; };

/** Contrôle et nettoie les étapes : rien d'inconnu n'entre en base, chaque étape a son identifiant. */
export async function checkSteps(em: EntityManager, input: unknown): Promise<JourneyStep[]> {
  let total = 0; const ids = new Set<string>();
  const walk = async (xs: unknown, depth: number): Promise<JourneyStep[]> => {
    if (!Array.isArray(xs)) return []; if (depth > 3) throw bad('TOO_DEEP', 'Pas plus de trois conditions imbriquées.');
    const out: JourneyStep[] = [];
    for (const x of xs as any[]) {
      if (++total > 40) throw bad('TOO_LONG', 'Pas plus de 40 étapes par parcours.');
      let id = /^[\w-]{6,40}$/.test(x?.id ?? '') && !ids.has(x.id) ? x.id : randomBytes(6).toString('hex'); ids.add(id);
      if (x?.type === 'wait') { const days = Math.trunc(Number(x.days) || 0), hours = Math.trunc(Number(x.hours) || 0); if (days < 0 || hours < 0 || days * 24 + hours < 1 || days > 365 || hours > 72) throw bad('BAD_WAIT', 'Attente : entre 1 heure et 365 jours.'); out.push({ id, type: 'wait', days, hours }); }
      else if (x?.type === 'email' || x?.type === 'sms') {
        const text = l10n(x.text, x.type === 'sms' ? 320 : 4000), subject = l10n(x.subject, 200), link = cut(x.link, 300), coupon = cut(x.coupon, 40).toUpperCase();
        if (!text.fr || (x.type === 'email' && !subject.fr)) throw bad('EMPTY', 'Chaque message doit avoir un objet et un texte en français.');
        if (link && !LINK.test(link)) throw bad('BAD_LINK', 'Lien attendu : /carte ou https://…');
        if (coupon && !(await em.existsBy(Coupon, { code: coupon }))) throw bad('BAD_COUPON', `Code promo inconnu : ${coupon}.`);
        if (/\{code\}/.test(text.fr + (text.ar ?? '') + subject.fr) && !coupon) throw bad('BAD_COUPON', 'Le texte utilise {code} : choisissez un code promo.');
        out.push({ id, type: x.type, text, ...(x.type === 'email' ? { subject, ...(link ? { link, cta: l10n(x.cta, 60) } : {}) } : {}), ...(coupon ? { coupon } : {}) });
      } else if (x?.type === 'task') { const text = l10n(x.text, 1000); if (!text.fr) throw bad('EMPTY', 'Décrivez la tâche à faire.'); out.push({ id, type: 'task', text }); }
      else if (x?.type === 'if') {
        if (!CONDITIONS.includes(x.cond)) throw bad('BAD_CONDITION', 'Choisissez une condition.');
        const s: JourneyStep = { id, type: 'if', cond: x.cond };
        if (x.cond.endsWith('_min')) { const v = Math.trunc(Number(x.value)); if (!(v > 0)) throw bad('BAD_CONDITION', 'Indiquez la valeur de la condition.'); s.value = v; }
        if (x.cond === 'shop') { if (!/^[0-9a-f-]{36}$/i.test(x.shopId ?? '') || !(await em.existsBy(Restaurant, { id: x.shopId }))) throw bad('BAD_CONDITION', 'Choisissez la boutique de la condition.'); s.shopId = x.shopId; }
        out.push({ ...s, yes: await walk(x.yes, depth + 1), no: await walk(x.no, depth + 1) });
      } else throw bad('BAD_STEP', 'Étape inconnue.');
    }
    return out;
  };
  return walk(input, 0);
}

/**
 * Entrées dans les parcours actifs. La base est relue chaque minute plutôt que branchée sur les commandes :
 * un parcours en défaut ne peut donc jamais gêner une vente. L'unicité (parcours, client, événement) évite les doublons.
 */
const SOURCES: Record<Trigger, string> = {
  'customer.registered': `SELECT c.id cid, 'once' k, c."favoriteRestaurantId" rid, c."createdAt" AS at FROM customers c`,
  'order.first': `SELECT o."customerId" cid, 'once' k, o."restaurantId" rid, o."completedAt" AS at FROM orders o WHERE o.status='COMPLETED' AND NOT EXISTS (SELECT 1 FROM orders p WHERE p."customerId"=o."customerId" AND p.status='COMPLETED' AND p."completedAt"<o."completedAt")`,
  'order.completed': `SELECT o."customerId" cid, o.id::text k, o."restaurantId" rid, o."completedAt" AS at FROM orders o WHERE o.status='COMPLETED'`,
  'order.failed': `SELECT o."customerId" cid, o.id::text k, o."restaurantId" rid, e."createdAt" AS at FROM orders o JOIN order_events e ON e."orderId"=o.id AND e."toStatus"='REJECTED'`,
  'reservation.completed': `SELECT x."customerId" cid, x.id::text k, x."restaurantId" rid, e."createdAt" AS at FROM reservations x JOIN reservation_events e ON e."reservationId"=x.id AND e."toStatus"='COMPLETED'`,
  // Le client entre le jour où il franchit le seuil : activer un parcours n'écrit pas d'un coup à tous les anciens clients.
  'customer.inactive': `SELECT DISTINCT ON (o."customerId") o."customerId" cid, o.id::text k, o."restaurantId" rid, o."completedAt" + make_interval(days => j."inactiveDays") AS at FROM orders o WHERE o.status='COMPLETED' ORDER BY o."customerId", o."completedAt" DESC`,
};
export async function enrolCustomers(ds: DataSource) {
  for (const j of await ds.manager.findBy(Journey, { active: true })) await ds.query(`
    INSERT INTO journey_runs ("journeyId","customerId",key,"restaurantId",queue,token)
    SELECT DISTINCT ON (s.cid) j.id, s.cid, s.k, s.rid, j.steps, replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','')
    FROM journeys j CROSS JOIN LATERAL (${SOURCES[j.trigger]}) s JOIN customers c ON c.id=s.cid AND c.status='ACTIVE'
    WHERE j.id=$1 AND j.active AND s.at <= now() AND s.at >= greatest(j."activatedAt", now()-interval '2 days')
      AND (j."restaurantIds"='{}' OR s.rid=ANY(j."restaurantIds"))
      AND NOT EXISTS (SELECT 1 FROM journey_runs r WHERE r."journeyId"=j.id AND r."customerId"=s.cid AND r.status='RUNNING')
    ORDER BY s.cid, s.at ON CONFLICT DO NOTHING`, [j.id]);
}

const pick = (v: I18n | undefined, l: string) => (l === 'ar' && v?.ar) || v?.fr || '';
export type Rendered = { subject: string | null; body: string };
export function render(s: JourneyStep, c: { firstName: string; locale: string }, shop: string, stop: string): Rendered {
  const l = c.locale === 'ar' ? 'ar' : 'fr', name = /[/@]|\w\.\w{2}/.test(c.firstName) ? '' : c.firstName, vars: Record<string, string> = { prenom: name, boutique: shop, code: s.coupon ?? '' };
  const fill = (t: string) => t.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m).replace(/ +([,.])/g, '$1').trim();
  if (s.type === 'sms') return { subject: null, body: fill(pick(s.text, l)) };
  const url = s.link ? (s.link.startsWith('/') ? `${config.publicUrl}/${l}${s.link === '/' ? '' : s.link}` : s.link) : '', cta = pick(s.cta, l) || (l === 'ar' ? 'اكتشف' : 'Découvrir');
  return { subject: fill(pick(s.subject, l)).replace(/[\r\n]+/g, ' '), body: `${fill(pick(s.text, l))}${url ? `\n\n→ ${cta.replace(/ : /g, ' ')} : ${url}` : ''}\n\n${l === 'ar' ? 'إيقاف هذه الرسائل' : 'Ne plus recevoir ces messages'} : ${stop}` };
}
export const stopUrl = (locale: string, run?: Pick<JourneyRun, 'id' | 'token'>) => `${config.publicUrl}/${locale === 'ar' ? 'ar' : 'fr'}/desabonnement${run ? `?id=${run.id}&token=${run.token}` : ''}`;

async function holds(em: EntityManager, s: JourneyStep, run: JourneyRun): Promise<boolean> {
  const one = async (q: string, p: unknown[]) => Number((await em.query(q, p))[0].n);
  switch (s.cond) {
    case 'ordered': return (await one(`SELECT count(*) n FROM orders WHERE "customerId"=$1 AND status NOT IN ('REJECTED','CANCELLED','SUBMITTED') AND "createdAt">$2`, [run.customerId, run.createdAt])) > 0;
    case 'orders_min': return (await one(`SELECT count(*) n FROM orders WHERE "customerId"=$1 AND status='COMPLETED'`, [run.customerId])) >= s.value!;
    case 'spent_min': return (await one(`SELECT COALESCE(sum(total),0)*1000 n FROM orders WHERE "customerId"=$1 AND status='COMPLETED'`, [run.customerId])) >= s.value!;
    case 'loyalty_min': return (await em.findBy(LoyaltyAccount, { customerId: run.customerId })).some((a) => a.balance >= s.value!);
    case 'opened_ticket': return (await one(`SELECT count(*) n FROM tickets WHERE "customerId"=$1 AND source<>'JOURNEY' AND status<>'RESOLVED'`, [run.customerId])) > 0;
    case 'shop': return run.restaurantId === s.shopId;
    default: return false;
  }
}
/** Messages envoyés entre 9 h et 20 h, heure de Tunis, et au plus un par client et par 24 h, tous parcours confondus. */
async function sendableAt(em: EntityManager, to: string, now: DateTime): Promise<DateTime> {
  const [last] = await em.query(`SELECT "createdAt" AS at FROM notifications WHERE template='journey' AND recipient=$1 AND "createdAt">$2 ORDER BY "createdAt" DESC LIMIT 1`, [to, now.minus({ hours: 24 }).toJSDate()]);
  let t = last ? DateTime.fromJSDate(last.at).plus({ hours: 24 }).setZone(ZONE) : now.setZone(ZONE);
  if (t.hour < 9) t = t.set({ hour: 9, minute: 0, second: 0, millisecond: 0 }); else if (t.hour >= 20) t = t.plus({ days: 1 }).set({ hour: 9, minute: 0, second: 0, millisecond: 0 });
  return t;
}
async function step(em: EntityManager, run: JourneyRun, j: Journey, now: DateTime) {
  const c = await em.findOneBy(Customer, { id: run.customerId, status: 'ACTIVE' }), out = async (stepId: string, result: string) => { await em.insert(JourneyLog, { journeyId: j.id, runId: run.id, stepId, result }); };
  if (!c) { run.status = 'EXITED'; run.queue = []; return; }
  if (j.exitOnOrder && (await holds(em, { id: '', type: 'if', cond: 'ordered' }, run))) { await out('exit', 'ordered'); run.status = 'EXITED'; run.queue = []; return; }
  const shop = run.restaurantId ? await em.findOneBy(Restaurant, { id: run.restaurantId }) : null, shopName = shop ? pick(shop.name as I18n, c.locale) : 'CIAO CIAO';
  for (let i = 0; i < 100 && run.queue.length; i++) {
    const s = run.queue[0], rest = run.queue.slice(1);
    if (s.type === 'wait') { await out(s.id, 'waited'); run.queue = rest; run.nextAt = now.plus({ days: s.days ?? 0, hours: s.hours ?? 0 }).toJSDate(); return; }
    if (s.type === 'if') { const ok = await holds(em, s, run); await out(s.id, ok ? 'yes' : 'no'); run.queue = [...((ok ? s.yes : s.no) ?? []), ...rest]; continue; }
    if (s.type === 'task') { await openTicket(em, { source: 'JOURNEY', category: 'general', subject: `Parcours « ${j.name} »`, name: `${c.firstName} ${c.lastName}`, email: c.email, phone: c.phone, locale: c.locale, customerId: c.id, restaurantId: run.restaurantId }, { author: 'SYSTEM', name: 'Parcours client', internal: true, body: s.text!.fr }); await out(s.id, 'done'); run.queue = rest; continue; }
    const to = s.type === 'email' ? c.email : c.phone, ok = s.type === 'email' ? c.marketingEmail && c.emailVerified : c.marketingSms && c.phoneVerified;
    const k = s.coupon ? await em.findOneBy(Coupon, { code: s.coupon }) : null, dead = s.coupon && (!k || !k.active || k.endsAt <= now.toJSDate() || k.startsAt > now.toJSDate());
    if (!to || !ok) await out(s.id, 'no_consent');
    else if (dead) await out(s.id, 'coupon_expired');
    else {
      const at = await sendableAt(em, to, now); if (at > now) { run.nextAt = at.toJSDate(); return; }
      await em.insert(Notification, { channel: s.type === 'email' ? 'EMAIL' : 'SMS', recipient: to, template: 'journey', entity: 'journey', entityId: run.id, ...render(s, c, shopName, stopUrl(c.locale, run)) });
      await out(s.id, 'sent');
    }
    run.queue = rest;
  }
  if (!run.queue.length) run.status = 'DONE';
}
/** Fait avancer les clients dont l'heure est venue. Un parcours en pause garde sa place à chacun. */
export async function advanceJourneys(ds: DataSource, now: DateTime = DateTime.now()) {
  for (let i = 0; i < 500; i++) {
    const more = await ds.transaction(async (em) => {
      const [r] = await em.query(`SELECT r.id FROM journey_runs r JOIN journeys j ON j.id=r."journeyId" AND j.active WHERE r.status='RUNNING' AND r."nextAt"<=$1 ORDER BY r."nextAt" LIMIT 1 FOR UPDATE OF r SKIP LOCKED`, [now.toJSDate()]);
      if (!r) return false;
      const run = await em.findOneByOrFail(JourneyRun, { id: r.id }), j = await em.findOneByOrFail(Journey, { id: run.journeyId });
      await step(em, run, j, now); await em.save(JourneyRun, run); return true;
    });
    if (!more) return;
  }
}
