import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { config } from '../config';
import { AppError } from '../common/errors';

export type WebhookEvent = { eventId: string; type: 'captured' | 'failed'; externalRef: string; amount: number };
/** Contrat à implémenter pour chaque prestataire (ClicToPay, Konnect, Paymee…). */
export interface PaymentProvider {
  name: string;
  createIntent(o: { paymentId: string; orderNumber: string; amount: number; currency: string; returnUrl: string }): Promise<{ externalRef: string; redirectUrl: string }>;
  verifyWebhook(raw: Buffer, headers: Record<string, unknown>): WebhookEvent;
  refund(o: { externalRef: string; amount: number; idempotencyKey: string }): Promise<{ providerRef: string }>;
}
export function sign(raw: string | Buffer, ts: number) { return createHmac('sha256', config.paymentWebhookSecret).update(`${ts}.`).update(raw).digest('hex'); }

/** Passerelle simulée pour la recette : aucun argent réel. */
class SandboxProvider implements PaymentProvider {
  name = 'sandbox';
  async createIntent(o: { returnUrl: string }) {
    const externalRef = 'sbx_' + randomBytes(16).toString('hex');
    return { externalRef, redirectUrl: `${config.publicUrl}/fr/paiement-test/${externalRef}?retour=${encodeURIComponent(o.returnUrl)}` };
  }
  verifyWebhook(raw: Buffer, h: Record<string, unknown>): WebhookEvent {
    const ts = Number(h['x-timestamp']), given = Buffer.from(String(h['x-signature'] ?? '')), want = Buffer.from(sign(raw, ts));
    if (!ts || Math.abs(Date.now() - ts) > 300_000 || given.length !== want.length || !timingSafeEqual(given, want)) throw new AppError(401, 'BAD_SIGNATURE', 'Signature invalide.');
    const e = JSON.parse(raw.toString());
    if (typeof e.eventId !== 'string' || typeof e.externalRef !== 'string' || !Number.isInteger(e.amount) || !['captured', 'failed'].includes(e.type)) throw new AppError(400, 'BAD_EVENT', 'Événement invalide.');
    return e;
  }
  async refund(o: { idempotencyKey: string }) { return { providerRef: 'sbx_re_' + o.idempotencyKey }; }
}
const registry: Record<string, PaymentProvider> = { sandbox: new SandboxProvider() };
export function provider(name = config.paymentProvider): PaymentProvider {
  const p = registry[name];
  if (!p || (name === 'sandbox' && !config.demoMode)) throw new AppError(503, 'PAYMENT_UNAVAILABLE', 'Le paiement en ligne n’est pas disponible.');
  return p;
}
export const onlinePaymentAvailable = () => { try { return !!provider(); } catch { return false; } };
