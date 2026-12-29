import { EntityManager } from 'typeorm';
import { Notification, SiteSetting } from '../entities';

type Vars = Record<string, string | number>;
type T = Record<'fr' | 'ar' | 'en', [subject: string, body: string]>;
export const TEMPLATES: Record<string, T> = {
  otp: {
    fr: ['Votre code CIAO CIAO', 'Votre code de vérification est {code}. Il expire dans 10 minutes.'],
    ar: ['رمز CIAO CIAO الخاص بك', 'رمز التحقق الخاص بك هو {code}. تنتهي صلاحيته خلال 10 دقائق.'],
    en: ['Your CIAO CIAO code', 'Your verification code is {code}. It expires in 10 minutes.'],
  },
  'reservation.received': {
    fr: ['Demande de réservation {number} reçue', 'Bonjour {name}, nous avons reçu votre demande pour {party} personne(s) le {date} chez {restaurant}. Elle est EN ATTENTE : le restaurant vous confirmera sa réponse. Suivi : {url}'],
    ar: ['تم استلام طلب الحجز {number}', 'مرحبا {name}، استلمنا طلبك لـ {party} أشخاص يوم {date} في {restaurant}. الطلب قيد الانتظار وسيرد عليك المطعم قريبا. المتابعة: {url}'],
    en: ['Reservation request {number} received', 'Hello {name}, we received your request for {party} guest(s) on {date} at {restaurant}. It is PENDING until the restaurant replies. Track it: {url}'],
  },
  'reservation.confirmed': {
    fr: ['Réservation {number} confirmée', 'Bonjour {name}, votre table pour {party} personne(s) le {date} chez {restaurant} est confirmée. {message}'],
    ar: ['تم تأكيد الحجز {number}', 'مرحبا {name}، تم تأكيد طاولتكم لـ {party} أشخاص يوم {date} في {restaurant}. {message}'],
    en: ['Reservation {number} confirmed', 'Hello {name}, your table for {party} on {date} at {restaurant} is confirmed. {message}'],
  },
  'reservation.rejected': {
    fr: ['Réservation {number} non disponible', 'Bonjour {name}, {restaurant} ne peut pas honorer votre demande du {date}. {message}'],
    ar: ['تعذر قبول الحجز {number}', 'مرحبا {name}، يتعذر على {restaurant} قبول طلبكم ليوم {date}. {message}'],
    en: ['Reservation {number} unavailable', 'Hello {name}, {restaurant} cannot accept your request for {date}. {message}'],
  },
  'reservation.updated': {
    fr: ['Réservation {number} modifiée', 'Bonjour {name}, votre réservation chez {restaurant} a été modifiée : {party} personne(s) le {date}. {message}'],
    ar: ['تم تعديل الحجز {number}', 'مرحبا {name}، تم تعديل حجزكم في {restaurant}: {party} أشخاص يوم {date}. {message}'],
    en: ['Reservation {number} updated', 'Hello {name}, your reservation at {restaurant} was updated: {party} guest(s) on {date}. {message}'],
  },
  'reservation.cancelled': {
    fr: ['Réservation {number} annulée', 'Bonjour {name}, la réservation du {date} chez {restaurant} est annulée. {message}'],
    ar: ['تم إلغاء الحجز {number}', 'مرحبا {name}، تم إلغاء حجز يوم {date} في {restaurant}. {message}'],
    en: ['Reservation {number} cancelled', 'Hello {name}, the reservation on {date} at {restaurant} is cancelled. {message}'],
  },
  'order.PENDING_ACCEPTANCE': {
    fr: ['Commande {number} reçue', 'Merci {name} ! Votre commande {number} ({total}) a été transmise à {restaurant}. Suivi : {url}'],
    ar: ['تم استلام الطلب {number}', 'شكرا {name}! تم إرسال طلبك {number} ({total}) إلى {restaurant}. المتابعة: {url}'],
    en: ['Order {number} received', 'Thank you {name}! Your order {number} ({total}) was sent to {restaurant}. Track it: {url}'],
  },
  'order.ACCEPTED': {
    fr: ['Commande {number} acceptée', 'Votre commande {number} est acceptée par {restaurant}. Suivi : {url}'],
    ar: ['تم قبول الطلب {number}', 'قبل {restaurant} طلبك {number}. المتابعة: {url}'],
    en: ['Order {number} accepted', '{restaurant} accepted your order {number}. Track it: {url}'],
  },
  'order.REJECTED': {
    fr: ['Commande {number} refusée', 'Désolé {name}, {restaurant} ne peut pas préparer la commande {number}. Motif : {message}'],
    ar: ['تم رفض الطلب {number}', 'عذرا {name}، لا يمكن لـ {restaurant} تحضير الطلب {number}. السبب: {message}'],
    en: ['Order {number} declined', 'Sorry {name}, {restaurant} cannot prepare order {number}. Reason: {message}'],
  },
  'order.READY_FOR_PICKUP': {
    fr: ['Commande {number} prête', 'Votre commande {number} vous attend chez {restaurant}. Code de retrait : {code}'],
    ar: ['الطلب {number} جاهز', 'طلبك {number} في انتظارك في {restaurant}. رمز الاستلام: {code}'],
    en: ['Order {number} ready', 'Your order {number} is waiting at {restaurant}. Pickup code: {code}'],
  },
  'order.OUT_FOR_DELIVERY': {
    fr: ['Commande {number} en route', 'Votre commande {number} est en cours de livraison. Code à donner au livreur si demandé : {code}'],
    ar: ['الطلب {number} في الطريق', 'طلبك {number} في طريقه إليك. الرمز عند الطلب: {code}'],
    en: ['Order {number} on its way', 'Your order {number} is on its way. Code for the courier if asked: {code}'],
  },
  'order.COMPLETED': {
    fr: ['Commande {number} terminée', 'Merci {name}, votre commande {number} est terminée. À très bientôt chez {restaurant} !'],
    ar: ['اكتمل الطلب {number}', 'شكرا {name}، اكتمل طلبك {number}. إلى اللقاء في {restaurant}!'],
    en: ['Order {number} completed', 'Thank you {name}, order {number} is complete. See you soon at {restaurant}!'],
  },
  'order.CANCELLED': {
    fr: ['Commande {number} annulée', 'La commande {number} chez {restaurant} est annulée. {message}'],
    ar: ['تم إلغاء الطلب {number}', 'تم إلغاء الطلب {number} في {restaurant}. {message}'],
    en: ['Order {number} cancelled', 'Order {number} at {restaurant} is cancelled. {message}'],
  },
  'payment.failed': {
    fr: ['Paiement non abouti – {number}', 'Le paiement de la commande {number} n’a pas abouti. Aucune préparation n’a été lancée. Suivi : {url}'],
    ar: ['فشل الدفع – {number}', 'لم تتم عملية دفع الطلب {number}. لم يبدأ التحضير. المتابعة: {url}'],
    en: ['Payment failed – {number}', 'Payment for order {number} did not go through. Nothing was prepared. Track it: {url}'],
  },
  'payment.refunded': {
    fr: ['Remboursement – {number}', 'Un remboursement de {total} a été effectué pour la commande {number}.'],
    ar: ['استرداد – {number}', 'تم استرداد {total} للطلب {number}.'],
    en: ['Refund – {number}', 'A refund of {total} was issued for order {number}.'],
  },
  'loyalty.earned': {
    fr: ['Vous avez gagné {points} points', 'Votre commande {number} vous rapporte {points} points chez {restaurant}. Solde : {balance}.'],
    ar: ['ربحت {points} نقطة', 'طلبك {number} أكسبك {points} نقطة في {restaurant}. الرصيد: {balance}.'],
    en: ['You earned {points} points', 'Order {number} earned you {points} points at {restaurant}. Balance: {balance}.'],
  },
  'ticket.received': {
    fr: ['Demande {number} reçue', 'Bonjour {name}, nous avons bien reçu votre demande ({subject}). Vous pouvez la compléter et lire nos réponses à tout moment. Suivi : {url}'],
    ar: ['استلمنا رسالتك {number}', 'مرحبا {name}، استلمنا رسالتك ({subject}). يمكنك إضافة معلومات وقراءة ردودنا في أي وقت. المتابعة: {url}'],
    en: ['Request {number} received', 'Hello {name}, we received your request ({subject}). You can add details and read our replies at any time. Track it: {url}'],
  },
  'ticket.reply': {
    fr: ['Réponse à votre demande {number}', 'Bonjour {name},\n\n{message}\n\nSuivi : {url}'],
    ar: ['رد على رسالتك {number}', 'مرحبا {name}،\n\n{message}\n\nالمتابعة: {url}'],
    en: ['Reply to your request {number}', 'Hello {name},\n\n{message}\n\nTrack it: {url}'],
  },
  'ticket.resolved': {
    fr: ['Votre demande {number} est traitée', 'Bonjour {name},\n\n{message}\n\nVotre demande est traitée. Vous pouvez encore y répondre, ou nous dire si vous êtes satisfait. Suivi : {url}'],
    ar: ['تمت معالجة رسالتك {number}', 'مرحبا {name}،\n\n{message}\n\nتمت معالجة رسالتك. يمكنك الرد عليها أو إخبارنا برأيك. المتابعة: {url}'],
    en: ['Your request {number} is resolved', 'Hello {name},\n\n{message}\n\nYour request is resolved. You can still reply, or tell us how we did. Track it: {url}'],
  },
  'staff.ticket': { fr: ['Nouvelle réponse du client – {number}', '{name} a répondu à la demande {number} ({subject}).'], ar: ['', ''], en: ['', ''] },
  'staff.ticket_late': { fr: ['Demande sans réponse – {number}', 'La demande {number} de {name} ({subject}) a dépassé le délai de réponse prévu.'], ar: ['', ''], en: ['', ''] },
  'staff.alert': { fr: ['Alerte ventes du {date}', '{message}'], ar: ['', ''], en: ['', ''] },
  'staff.reservation': {
    fr: ['Nouvelle demande de réservation {number}', '{name} ({phone}) demande une table pour {party} le {date} chez {restaurant}.'], ar: ['', ''], en: ['', ''],
  },
  'staff.order': { fr: ['Nouvelle commande {number}', 'Commande {number} de {name} ({total}) à traiter chez {restaurant}.'], ar: ['', ''], en: ['', ''] },
  contact: { fr: ['[Contact – {category}] {name}', '{name} <{email}> {phone}\n\n{message}'], ar: ['', ''], en: ['', ''] },
};
const fill = (s: string, v: Vars) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? '')).trim();

/** Met en file une notification transactionnelle ; l'envoi est réalisé par le worker. */
export async function notify(em: EntityManager, to: { email?: string | null; phone?: string | null; locale?: string }, template: string, vars: Vars, entity?: string, entityId?: string) {
  const lang = to.locale === 'ar' || to.locale === 'en' ? to.locale : 'fr', own = (await em.findOneBy(SiteSetting, { key: 'messages' }))?.value as any;
  const [subject, body] = own?.[template]?.[lang] ?? TEMPLATES[template][lang];
  // Un nom saisi en invité ne doit pas servir à glisser un lien dans un email envoyé à un tiers.
  if (template !== 'contact' && /[/@]|\w\.\w{2}/.test(String(vars.name ?? ''))) vars = { ...vars, name: '' };
  const base = { template, body: fill(body, vars), entity: entity ?? null, entityId: entityId ?? null };
  if (to.email) await em.insert(Notification, { ...base, channel: 'EMAIL', recipient: to.email, subject: fill(subject, vars).replace(/[\r\n]+/g, ' ') });
  if (to.phone) await em.insert(Notification, { ...base, channel: 'SMS', recipient: to.phone });
}
export const money = (m: number) => `${Math.floor(m / 1000)},${String(m % 1000).padStart(3, '0')} DT`;
