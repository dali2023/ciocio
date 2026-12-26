const bool = (v?: string) => v === 'true' || v === '1';
export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://ciao:ciao@localhost:5432/ciao',
  publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, ''),
  cookieSecure: bool(process.env.COOKIE_SECURE),
  /** Recette uniquement : expose les codes OTP dans la réponse et active la passerelle de paiement simulée. */
  demoMode: bool(process.env.DEMO_MODE),
  paymentProvider: process.env.PAYMENT_PROVIDER || (bool(process.env.DEMO_MODE) ? 'sandbox' : ''),
  paymentWebhookSecret: process.env.PAYMENT_WEBHOOK_SECRET ?? '',
  internalKey: process.env.INTERNAL_KEY ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? './uploads',
  smtp: { host: process.env.SMTP_HOST ?? '', port: Number(process.env.SMTP_PORT || 587), user: process.env.SMTP_USER ?? '', password: process.env.SMTP_PASSWORD ?? '' },
  mailReplyTo: process.env.MAIL_REPLY_TO ?? '',
  mailFrom: process.env.MAIL_FROM || 'CIAO CIAO <no-reply@localhost>',
  smsWebhookUrl: process.env.SMS_WEBHOOK_URL ?? '',
  smsWebhookToken: process.env.SMS_WEBHOOK_TOKEN ?? '',
  unpaidOrderMinutes: Number(process.env.UNPAID_ORDER_MINUTES ?? 30),
};
export function assertConfig() {
  if (config.paymentProvider && config.paymentWebhookSecret.length < 16)
    throw new Error('PAYMENT_WEBHOOK_SECRET (16 caractères minimum) est requis quand le paiement en ligne est actif.');
}
