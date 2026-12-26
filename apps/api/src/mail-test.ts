import { randomUUID } from 'node:crypto';
import { config } from './config';
import { createMailer, deliver } from './modules/mail';

/** Vérifie la connexion SMTP et envoie un email réel : node dist/mail-test.js adresse@exemple.tn */
async function run() {
  const to = process.argv[2], m = createMailer();
  if (!to?.includes('@')) throw new Error('Indiquez une adresse : node dist/mail-test.js vous@exemple.tn');
  if (!m) throw new Error('SMTP_HOST est vide dans .env.');
  console.log(`Serveur ${config.smtp.host}:${config.smtp.port}, compte ${config.smtp.user || '(aucun)'}, expéditeur ${config.mailFrom}`);
  await m.verify(); console.log('Connexion et authentification réussies.');
  await deliver(m, to, { id: randomUUID(), template: 'test', subject: 'Test des emails CIAO CIAO', body: 'Cet email confirme que l’envoi fonctionne.\nVérifiez qu’il n’est pas arrivé dans les indésirables.' });
  console.log(`Email accepté par le serveur pour ${to}.`);
}
run().then(() => process.exit(0), (e) => {
  const aide: Record<string, string> = { EAUTH: 'Identifiant ou mot de passe refusé.', ESOCKET: 'Connexion impossible : vérifiez SMTP_HOST, SMTP_PORT et le chiffrement.', ETIMEDOUT: 'Serveur injoignable : port bloqué par l’hébergeur ?', EDNS: 'SMTP_HOST introuvable.', EENVELOPE: 'Expéditeur ou destinataire refusé : MAIL_FROM est-il autorisé pour ce compte ?' };
  console.error(`Échec : ${aide[e.code] ?? ''} ${e.message}`); process.exit(1);
});
