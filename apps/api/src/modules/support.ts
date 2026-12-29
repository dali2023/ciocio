import { randomBytes } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { config } from '../config';
import { GLOBAL_ROLES, ROLE_PERMISSIONS } from '../common/auth';
import { notifyOps } from '../common/events';
import { Priority, SiteSetting, StaffUser, Ticket, TicketMessage } from '../entities';
import { notify } from './notify';

export type SupportSettings = {
  /** Heures pour la première réponse, par priorité. Vide = aucun délai suivi. */
  hours: Partial<Record<Priority, number>>;
  /** Personne qui reçoit d'office les demandes d'un sujet. */
  assign: Record<string, string>;
  canned: { title: string; text: { fr: string; ar?: string } }[];
  /** Mots qui font proposer une priorité plus haute. */
  words: { URGENT: string[]; HIGH: string[] };
};
export const DEFAULT_WORDS: SupportSettings['words'] = {
  URGENT: ['allergie', 'allergique', 'malade', 'intoxication', 'hôpital', 'حساسية', 'تسمم', 'مريض'],
  HIGH: ['remboursement', 'rembourser', 'plainte', 'inadmissible', 'scandale', 'jamais reçu', 'pas reçu', 'erreur', 'froid', 'périmé', 'retard', 'استرجاع', 'شكوى', 'تأخير', 'لم أستلم'],
};
export async function supportSettings(em: EntityManager): Promise<SupportSettings> {
  const v = (await em.findOneBy(SiteSetting, { key: 'support' }))?.value as Partial<SupportSettings> | undefined;
  return { hours: {}, assign: {}, canned: [], words: DEFAULT_WORDS, ...v };
}
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Lecture automatique du message : simple repérage de mots, expliqué à l'écran et toujours validé par une personne. */
export function suggestPriority(text: string, words: SupportSettings['words']): { priority: Priority; word: string } | null {
  const t = ` ${plain(text).replace(/[^\p{L}\d]+/gu, ' ')} `;
  for (const priority of ['URGENT', 'HIGH'] as const) for (const w of words[priority] ?? []) if (w.trim() && t.includes(` ${plain(w).trim().replace(/[^\p{L}\d]+/gu, ' ')} `)) return { priority, word: w };
  return null;
}
export const ticketUrl = (t: Ticket) => `${config.publicUrl}/${t.locale === 'ar' ? 'ar' : 'fr'}/demande/${t.id}?t=${t.token}`;
export const dueAt = (from: Date, p: Priority, s: SupportSettings) => (s.hours[p] ? new Date(from.getTime() + s.hours[p]! * 3600_000) : null);
export const handles = (u: StaffUser, restaurantId: string | null) => u.active && ROLE_PERMISSIONS[u.role].includes('support.manage') && (GLOBAL_ROLES.includes(u.role) || (!!restaurantId && u.restaurantIds.includes(restaurantId)));

export async function openTicket(em: EntityManager, d: Partial<Ticket> & Pick<Ticket, 'category' | 'subject' | 'name'>, m: Pick<TicketMessage, 'author' | 'body'> & Partial<TicketMessage>) {
  const s = await supportSettings(em), [{ n }] = await em.query(`SELECT nextval('ticket_number_seq') n`), priority = d.priority ?? 'NORMAL';
  const auto = s.assign[d.category] ? await em.findOneBy(StaffUser, { id: s.assign[d.category] }) : null;
  const t = await em.save(Ticket, em.create(Ticket, { status: 'NEW', ...d, priority, number: `D-${String(n).padStart(6, '0')}`, token: randomBytes(18).toString('base64url'), dueAt: dueAt(new Date(), priority, s), assigneeId: d.assigneeId ?? (auto && handles(auto, d.restaurantId ?? null) ? auto.id : null) }));
  await em.save(TicketMessage, em.create(TicketMessage, { ...m, name: m.name ?? d.name, ticketId: t.id }));
  await notifyOps(em, { kind: 'ticket', action: 'new', restaurantId: t.restaurantId, id: t.id, number: t.number, status: t.status });
  return t;
}
/** Email si le client en a un, sinon SMS. */
export const tellClient = (em: EntityManager, t: Ticket, template: string, message = '') =>
  notify(em, { ...(t.email ? { email: t.email } : { phone: t.phone }), locale: t.locale }, template, { number: t.number, name: t.name, subject: t.subject, message, url: ticketUrl(t) }, 'ticket', t.id);
/** Prévient la personne en charge, à défaut la boîte prévue pour ce sujet. */
export async function tellStaff(em: EntityManager, t: Ticket, template: string) {
  const u = t.assigneeId ? await em.findOneBy(StaffUser, { id: t.assigneeId, active: true }) : null, site = (await em.findOneBy(SiteSetting, { key: 'site' }))?.value as any;
  const to = u?.email ?? (site?.contactRouting?.[t.category] || site?.contactRouting?.general || site?.email);
  if (to) await notify(em, { email: to }, template, { number: t.number, name: t.name, subject: t.subject }, 'ticket', t.id);
}
/** Demandes ayant dépassé leur délai de première réponse : une seule alerte chacune. */
export async function alertLate(em: EntityManager) {
  const rows: { id: string }[] = (await em.query(`UPDATE tickets SET "lateNotifiedAt"=now() WHERE id IN (SELECT id FROM tickets WHERE "dueAt" < now() AND "firstReplyAt" IS NULL AND status<>'RESOLVED' AND "lateNotifiedAt" IS NULL LIMIT 50 FOR UPDATE SKIP LOCKED) RETURNING id`))[0];
  for (const { id } of rows) await tellStaff(em, await em.findOneByOrFail(Ticket, { id }), 'staff.ticket_late');
}
const STOP = new Set('avec pour dans vous nous votre notre vos nos une des les est sont pas plus que qui quoi mais donc cette ces cela bonjour bonsoir merci cordialement salut avoir etre etait faire fait aussi tres bien tout tous toute toutes comme sans sous chez deux trois peut puis quand sur aux elle ils leur mon mes ses son par car jai suis avait avez voulais voudrais souhaite demande inscription commande numero تشاو شكرا مرحبا السلام عليكم على الى من في هذا هذه'.split(' '));
/** Mots revenant dans plusieurs demandes : sujets à traiter dans une page d'aide. */
export function commonWords(texts: string[]) {
  const n = new Map<string, number>();
  for (const x of texts) for (const w of new Set(plain(x).match(/[\p{L}]{4,}/gu) ?? [])) if (!STOP.has(w)) n.set(w, (n.get(w) ?? 0) + 1);
  return [...n].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([word, count]) => ({ word, count }));
}
