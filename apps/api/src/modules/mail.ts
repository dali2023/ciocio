import { createTransport, type Transporter } from 'nodemailer';
import { config } from '../config';
import type { Notification } from '../entities';

type Smtp = { host: string; port: number; user: string; password: string };
export function createMailer(s: Smtp = config.smtp): Transporter | null {
  if (!s.host) return null;
  return createTransport({
    host: s.host, port: s.port, secure: s.port === 465,
    // Jamais d'identifiants en clair : STARTTLS est exigé dès qu'un compte est utilisé.
    requireTLS: !!s.user && s.port !== 465, auth: s.user ? { user: s.user, pass: s.password } : undefined,
    connectionTimeout: 15_000, greetingTimeout: 15_000, socketTimeout: 30_000,
  });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LABEL = {
  fr: { order: 'Suivre ma commande', reservation: 'Suivre ma réservation', ticket: 'Voir ma demande', stop: 'Ne plus recevoir ces messages', foot: 'Croissanterie, pâtisserie et glacerie depuis 1997' },
  ar: { order: 'متابعة طلبي', reservation: 'متابعة حجزي', ticket: 'عرض رسالتي', stop: 'إيقاف هذه الرسائل', foot: 'كرواسون ومرطبات ومثلجات منذ 1997' },
  en: { order: 'Track my order', reservation: 'Track my reservation', ticket: 'View my request', stop: 'Unsubscribe', foot: 'Croissants, pastries and ice cream since 1997' },
};
/** Un code affiché en grand : vérification, retrait ou remise au livreur. */
const CODE: Record<string, RegExp> = { otp: /\b\d{6}\b/, 'order.READY_FOR_PICKUP': /\b\d{4,6}$/, 'order.OUT_FOR_DELIVERY': /\b\d{4,6}$/ };

/** Email de parcours : texte, puis bouton éventuel « libellé : adresse », puis lien de désinscription, un par ligne. */
export function journeyParts(body: string) {
  const own = config.publicUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), lines = body.split('\n'), stop = lines.pop()!.match(new RegExp(`(${own}/\\S+)$`))?.[1] ?? '';
  while (lines.at(-1) === '') lines.pop();
  const m = lines.at(-1)?.match(/^→ (.+) : (\S+)$/); if (m) { lines.pop(); while (lines.at(-1) === '') lines.pop(); }
  return { text: lines.join('\n'), label: m?.[1] ?? '', link: m?.[2] ?? '', stop };
}
export type Mail = Pick<Notification, 'template' | 'subject' | 'body'>;
export function renderHtml(n: Mail) {
  const lang = /[\u0600-\u06ff]/.test(n.subject ?? '') ? 'ar' : /\bTrack it: |\b(Your|Order|Reservation|Refund|Request)\b/.test(`${n.subject} ${n.body}`) && !/\b(Votre|votre|Commande|Réservation|Demande)\b/.test(n.subject ?? '') ? 'en' : 'fr';
  const L = LABEL[lang], rtl = lang === 'ar', align = rtl ? 'right' : 'left';
  const internal = n.template === 'contact' || n.template.startsWith('staff.');
  let body = n.body, link = '', label = '', stop = '';
  if (n.template.startsWith('staff.')) {
    const page = n.template === 'staff.order' ? 'commandes' : n.template.startsWith('staff.ticket') ? 'service-client' : n.template === 'staff.alert' ? 'analyses' : 'reservations';
    link = `${config.publicUrl}/admin/${page}`; label = 'Ouvrir le back-office';
  } else if (n.template === 'contact') { link = `${config.publicUrl}/admin/service-client`; label = 'Répondre dans le back-office';
  } else if (n.template === 'journey') {
    const u = journeyParts(body); body = u.text; link = u.link; label = u.label; stop = u.stop;
  } else if (!internal) {
    // Seuls nos propres liens deviennent des boutons, jamais un texte saisi par un tiers.
    const m = body.match(/\s*(?:Suivi : |المتابعة: |Track it: )(\S+)$/) ?? body.match(/\s*(\S+)$/);
    if (m && m[1].startsWith(`${config.publicUrl}/`)) { link = m[1]; body = body.slice(0, m.index); label = n.template.startsWith('reservation.') ? L.reservation : n.template.startsWith('ticket.') ? L.ticket : L.order; }
  }
  const code = body.match(CODE[n.template] ?? /$^/)?.[0];
  const font = "font-family:Lato,'Segoe UI',Tahoma,Arial,sans-serif";
  return `<!doctype html><html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(n.subject ?? 'CIAO CIAO')}</title></head>
<body style="margin:0;background:#f6efe5"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td align="center" style="background:#3d2e2b;padding:24px"><img src="${esc(config.publicUrl)}/images/ciao-wordmark.png" width="150" alt="Ciao Ciao" style="display:block;border:0;color:#f9d957;font:italic 28px Georgia,serif"></td></tr>
<tr><td align="${align}" style="padding:32px 28px;color:#33241f;${font};font-size:16px;line-height:1.6">
<h1 style="margin:0 0 16px;font-family:'Playfair Display',Georgia,serif;font-size:24px;line-height:1.3;font-weight:500">${esc(n.subject ?? '')}</h1>
<p style="margin:0">${esc(body).replace(/\n/g, '<br>')}</p>
${code ? `<p dir="ltr" style="margin:24px 0 0;padding:16px;background:#3d2e2b;border-radius:12px;color:#f9d957;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px">${code}</p>` : ''}
${link ? `<p style="margin:28px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#704b37;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 26px;border-radius:999px">${label}</a></p>` : ''}
</td></tr><tr><td align="center" style="padding:18px 28px;border-top:1px solid #eee3d3;color:#6f5b4a;${font};font-size:13px">CIAO CIAO<br>${L.foot}${stop ? `<br><a href="${esc(stop)}" style="color:#6f5b4a">${L.stop}</a>` : ''}</td></tr></table></td></tr></table></body></html>`;
}

/** Bouton « Se désabonner » des messageries, sans passer par une page. */
function unsubscribe(n: Mail): Record<string, string> {
  const q = n.template === 'journey' ? journeyParts(n.body).stop.split('?')[1] : ''; if (!q) return {};
  return { 'List-Unsubscribe': `<${config.publicUrl}/api/v1/journeys/unsubscribe?${q}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}
export async function deliver(mailer: Transporter, to: string, n: Mail & { id: string }, replyTo?: string | null) {
  const domain = config.mailFrom.match(/@([^>\s]+)/)?.[1] ?? 'localhost';
  await mailer.sendMail({
    from: config.mailFrom, to: { name: '', address: to }, replyTo: replyTo || config.mailReplyTo || undefined, subject: n.subject ?? 'CIAO CIAO',
    text: n.body, html: renderHtml(n), messageId: `<${n.id}@${domain}>`, headers: { 'Auto-Submitted': 'auto-generated', ...unsubscribe(n) },
  });
}
/** Refus définitif du destinataire ou du message : inutile de réessayer. Un défaut d'authentification, lui, se corrige. */
export const isPermanent = (e: any) => ['EENVELOPE', 'EMESSAGE'].includes(e?.code) && e.responseCode >= 500;
