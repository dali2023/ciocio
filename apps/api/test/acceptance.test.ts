import { boot } from './setup';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';

let t: Awaited<ReturnType<typeof boot>>, a = '', b = '', root = '', compta = '';
before(async () => { t = await boot(); a = await t.login('a@t.tn'); b = await t.login('b@t.tn'); root = await t.login('root@t.tn'); compta = await t.login('compta@t.tn'); });
after(() => t?.close());
const complete = async (id: string) => {
  const { handoverCode } = await t.em.findOneByOrFail(t.E.Order, { id });
  for (const s of ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP']) assert.equal((await t.setStatus(id, s, a)).status, 200, s);
  return t.setStatus(id, 'COMPLETED', a, { code: handoverCode });
};

test('19 – catalogue limité au restaurant choisi', async () => {
  const names = (r: any) => r.body.products.map((p: any) => p.sku).sort();
  assert.deepEqual(names(await t.api(`/restaurants/${t.A.id}/catalog`)), ['MARGHERITA']);
  assert.deepEqual(names(await t.api(`/restaurants/${t.B.id}/catalog`)), ['LASAGNE', 'MARGHERITA']);
});
test('20 – produit indisponible refusé, y compris depuis un ancien panier', async () => {
  assert.equal((await t.order({ items: [{ productId: t.onlyB.id, quantity: 1 }], expectedTotal: 18000 })).body.code, 'CART_INVALID');
  await t.api(`/admin/restaurants/${t.A.id}/products/${t.both.id}`, { method: 'PUT', body: { available: false }, cookie: a });
  const r = await t.order(); assert.equal(r.status, 422); assert.equal(r.body.details[0].code, 'PRODUCT_UNAVAILABLE');
  await t.api(`/admin/restaurants/${t.A.id}/products/${t.both.id}`, { method: 'PUT', body: { available: true }, cookie: a });
});
test('21 – Click & Collect : numéro unique, options et total recalculés', async () => {
  const [x, y] = [await t.order(), await t.order()];
  assert.equal(x.status, 201, JSON.stringify(x.body)); assert.equal(x.body.total, 33500); assert.notEqual(x.body.number, y.body.number);
  assert.equal((await t.order({ expectedTotal: 1 })).body.code, 'TOTAL_CHANGED');
  assert.equal((await t.order({ items: [{ productId: t.both.id, quantity: 1 }] })).body.details[0].code, 'INVALID_OPTIONS');
  assert.equal((await t.api(`/orders/${x.body.id}`)).status, 404, 'sans jeton');
  assert.equal((await t.api(`/orders/${x.body.id}?token=${x.body.trackingToken}`)).status, 200);
});
test('22 – livraison uniquement en zone desservie', async () => {
  const d = (sector: string) => t.order({ fulfillment: 'DELIVERY', address: { line: '1 rue X', sector }, expectedTotal: 36500 });
  assert.equal((await d('Sfax')).body.details[0].code, 'OUT_OF_ZONE');
  const ok = await d('la marsa'); assert.equal(ok.status, 201); assert.equal(ok.body.deliveryFee, 3000);
});
test('23 – répétition réseau : une commande, un paiement', async () => {
  const key = randomUUID(), rs = await Promise.all(Array.from({ length: 6 }, () => t.order({}, undefined, key)));
  assert.deepEqual(rs.map((r) => r.status), Array(6).fill(201)); assert.equal(new Set(rs.map((r) => r.body.id)).size, 1);
  assert.equal(await t.em.countBy(t.E.Order, { idempotencyKey: key }), 1); assert.equal(await t.em.countBy(t.E.Payment, { orderId: rs[0].body.id }), 1);
  assert.equal((await t.order({ items: [{ productId: t.both.id, quantity: 1, optionIds: [t.large.id] }], expectedTotal: 16750 }, undefined, key)).body.code, 'IDEMPOTENCY_MISMATCH');
});
test('24 – cycle de vie : transitions autorisées seulement', async () => {
  const { body: o } = await t.order();
  assert.equal((await t.api('/admin/orders?status=PENDING_ACCEPTANCE', { cookie: a })).body.items.some((x: any) => x.id === o.id), true);
  assert.equal((await t.setStatus(o.id, 'READY_FOR_PICKUP', a)).body.code, 'INVALID_TRANSITION');
  assert.equal((await t.setStatus(o.id, 'REJECTED', a)).body.code, 'REASON_REQUIRED');
  await t.setStatus(o.id, 'ACCEPTED', a); await t.setStatus(o.id, 'PREPARING', a); await t.setStatus(o.id, 'READY_FOR_PICKUP', a);
  assert.equal((await t.setStatus(o.id, 'COMPLETED', a, { code: '0000' })).body.code, 'BAD_CODE');
});
test('25 & 27 – réservation en attente jusqu’à décision, client notifié', async () => {
  const { body: x } = await t.resa({ partySize: 2, startsAt: t.tomorrow(9) }); assert.equal(x.status, 'PENDING');
  assert.equal((await t.api(`/reservations/${x.id}?token=${x.trackingToken}`)).body.status, 'PENDING');
  assert.equal((await t.api(`/admin/reservations/${x.id}/status`, { method: 'PATCH', body: { status: 'CONFIRMED' }, cookie: a })).body.status, 'CONFIRMED');
  const n = await t.em.findBy(t.E.Notification, { entityId: x.id }); assert.deepEqual(n.map((i) => i.template).sort(), ['reservation.confirmed', 'reservation.received']);
});
test('26 – deux agents ne dépassent pas la capacité', async () => {
  const [x, y] = [(await t.resa()).body, (await t.resa({ contactPhone: '20999999' })).body];
  const rs = await Promise.all([x, y].map((r) => t.api(`/admin/reservations/${r.id}/status`, { method: 'PATCH', body: { status: 'CONFIRMED' }, cookie: a })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]); assert.equal(rs.find((r) => r.status === 409)!.body.code, 'CAPACITY_EXCEEDED');
});
test('28 – fidélité isolée par restaurant, une seule fois, reprise au remboursement', async () => {
  const c = await t.customer('fid@t.tn'), { body: o } = await t.order({}, c);
  assert.equal((await complete(o.id)).status, 200);
  const bal = async () => Object.fromEntries((await t.api('/customers/me/loyalty', { cookie: c })).body.map((x: any) => [x.restaurantId, x.balance]));
  assert.deepEqual(await bal(), { [t.A.id]: 33, [t.B.id]: 0 });
  assert.equal((await t.setStatus(o.id, 'COMPLETED', a)).status, 409);
  await assert.rejects(t.ds.query('UPDATE loyalty_transactions SET points=999'), /ajout seul/);
  const w = (await t.api(`/admin/loyalty/${t.B.id}/rewards`, { body: { name: { fr: 'Remise' }, points: 10, discount: 5000, minCart: 0, active: true }, cookie: b })).body;
  const spend = await t.order({ rewardId: w.id, restaurantId: t.B.id, items: [{ productId: t.onlyB.id, quantity: 1 }], expectedTotal: 13000 }, c); assert.equal(spend.body.details[0].code, 'REWARD_INVALID');
  const p = await t.em.findOneByOrFail(t.E.Payment, { orderId: o.id });
  assert.equal((await t.api(`/admin/payments/${p.id}/refund`, { body: { reason: 'erreur' }, cookie: a })).status, 403);
  assert.equal((await t.api(`/admin/payments/${p.id}/refund`, { body: { reason: 'erreur' }, cookie: compta })).body.status, 'REFUNDED');
  assert.equal((await bal())[t.A.id], 0);
});
test('récompense : points débités puis restitués après refus', async () => {
  const c = await t.customer('rew@t.tn'), id = (await t.api('/customers/me', { cookie: c })).body.id;
  await t.api('/admin/loyalty-adjustments', { body: { customerId: id, restaurantId: t.A.id, points: 50, reason: 'geste' }, cookie: root });
  const w = (await t.api(`/admin/loyalty/${t.A.id}/rewards`, { body: { name: { fr: '5 DT' }, points: 40, discount: 5000, minCart: 0, active: true }, cookie: a })).body;
  const o = await t.order({ rewardId: w.id, expectedTotal: 28500 }, c); assert.equal(o.status, 201, JSON.stringify(o.body));
  const acc = () => t.em.findOneByOrFail(t.E.LoyaltyAccount, { customerId: id }); assert.equal((await acc()).balance, 10);
  await t.setStatus(o.body.id, 'REJECTED', a, { reason: 'rupture' }); assert.equal((await acc()).balance, 50);
});
test('29 – aucun accès inter-restaurant', async () => {
  const { body: o } = await t.order(), { body: x } = await t.resa({ partySize: 1, startsAt: t.tomorrow(15) }), w = { method: 'PATCH', cookie: b };
  const denied = [
    t.api(`/admin/orders/${o.id}`, { cookie: b }), t.setStatus(o.id, 'ACCEPTED', b), t.api(`/admin/orders?restaurantId=${t.A.id}`, { cookie: b }), t.api(`/admin/reservations/${x.id}`, { cookie: b }),
    t.api(`/admin/reservations/${x.id}/status`, { ...w, body: { status: 'CONFIRMED' } }), t.api(`/admin/restaurants/${t.A.id}/settings`, { ...w, body: { minOrder: 1 } }), t.api(`/admin/restaurants/${t.A.id}/products/${t.both.id}`, { cookie: b, method: 'PUT', body: { price: 1 } }),
    t.api(`/admin/loyalty/${t.A.id}`, { cookie: b }), t.api(`/admin/dashboard?restaurantId=${t.A.id}`, { cookie: b }), t.api(`/admin/payments?restaurantId=${t.A.id}`, { cookie: b }),
    t.api('/admin/staff', { cookie: b, body: { email: 'x@t.tn', name: 'xx', role: 'SUPER_ADMIN', restaurantIds: [t.B.id], password: 'motdepasse-1' } }), t.api('/admin/audit', { cookie: b }),
  ];
  assert.deepEqual((await Promise.all(denied)).map((r) => r.status), Array(12).fill(403));
  assert.equal((await t.api('/admin/orders', { cookie: b })).body.items.some((i: any) => i.restaurantId === t.A.id), false);
  assert.equal((await t.api('/admin/orders')).status, 401);
  const prep = await t.login('prep@t.tn'); assert.equal((await t.setStatus(o.id, 'ACCEPTED', prep)).status, 403);
});
test('30 – un changement de prix ne touche pas l’historique', async () => {
  const { body: o } = await t.order(), url = `/admin/restaurants/${t.A.id}/products/${t.both.id}`;
  await t.api(url, { method: 'PUT', body: { price: 99000 }, cookie: a });
  const r = (await t.api(`/admin/orders/${o.id}`, { cookie: a })).body; assert.equal(r.total, 33500); assert.equal(r.items[0].unitPrice, 16750);
  await t.api(url, { method: 'PUT', body: { price: 12500 }, cookie: a });
  assert.ok(await t.em.existsBy(t.E.OutboxEvent, { type: 'PriceChanged' }));
});
test('31 – paiement en ligne : webhook signé, rejoué sans effet', async () => {
  const { sign } = await import('../src/modules/providers');
  const { body: o } = await t.order({ paymentMethod: 'ONLINE' }); assert.equal(o.status, 'SUBMITTED');
  assert.equal((await t.setStatus(o.id, 'ACCEPTED', a)).status, 409);
  const { redirectUrl } = (await t.api('/payments/intent', { body: { orderId: o.id, token: o.trackingToken } })).body, ref = /sbx_\w+/.exec(redirectUrl)![0];
  assert.equal((await t.api('/payments/intent', { body: { orderId: o.id, token: o.trackingToken } })).body.redirectUrl, redirectUrl);
  const hook = (e: any, ts = Date.now(), sig?: string) => { const raw = JSON.stringify(e); return t.api('/payments/webhook/sandbox', { body: raw, headers: { 'x-timestamp': String(ts), 'x-signature': sig ?? sign(raw, ts) } }); };
  const e = { eventId: 'evt-1', type: 'captured', externalRef: ref, amount: 33500 };
  assert.equal((await hook(e, Date.now(), 'x'.repeat(64))).status, 401); assert.equal((await hook(e, Date.now() - 600_000)).status, 401);
  assert.equal((await hook({ ...e, eventId: 'evt-0', amount: 1 })).body.code, 'AMOUNT_MISMATCH');
  const rs = await Promise.all([hook(e), hook(e), hook(e), hook({ ...e, eventId: 'evt-2' })]); assert.deepEqual(rs.map((r) => r.status), [200, 200, 200, 200]); assert.equal(rs.filter((r) => r.body.ok).length, 1);
  const full = await t.em.findOneOrFail(t.E.Order, { where: { id: o.id }, relations: { events: true } });
  assert.equal(full.status, 'PENDING_ACCEPTANCE'); assert.equal(full.paymentStatus, 'CAPTURED'); assert.equal(full.events!.filter((x) => x.toStatus === 'PENDING_ACCEPTANCE').length, 1);
  await t.setStatus(o.id, 'REJECTED', a, { reason: 'fermé' }); const p = await t.em.findOneByOrFail(t.E.Payment, { orderId: o.id }); assert.equal(p.status, 'REFUND_PENDING');
  assert.equal((await t.api(`/admin/payments/${p.id}/refund`, { body: { reason: 'refus' }, cookie: compta })).body.status, 'REFUNDED');
});
test('coupon : plafond tenu sous concurrence et libéré après annulation', async () => {
  await t.api('/admin/coupons', { cookie: root, body: { code: 'ciao10', label: '10 %', type: 'PERCENT', value: 10, startsAt: '2020-01-01T00:00:00Z', endsAt: '2099-01-01T00:00:00Z', maxUses: 1 } });
  const rs = await Promise.all([1, 2, 3].map((i) => t.order({ couponCode: 'CIAO10', expectedTotal: 30150, contactPhone: `2011111${i}` }))); assert.deepEqual(rs.map((r) => r.status).sort(), [201, 422, 422]);
  const o = rs.find((r) => r.status === 201)!.body; assert.equal(o.discount, 3350);
  assert.equal((await t.api(`/orders/${o.id}/cancel`, { body: { token: o.trackingToken } })).body.status, 'CANCELLED');
  assert.equal((await t.order({ couponCode: 'CIAO10', expectedTotal: 30150 })).status, 201);
});
test('compte : OTP limité, CSRF, rattachement invité, anonymisation', async () => {
  const g = (await t.order({ contactEmail: 'inv@t.tn' })).body;
  const r = await t.api('/auth/register', { body: { firstName: 'A', lastName: 'B', email: 'inv@t.tn', password: 'motdepasse-1' } });
  const wrong = r.body.devCode === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++) assert.equal((await t.api('/auth/otp/verify', { body: { identifier: 'inv@t.tn', code: wrong } })).body.code, 'BAD_OTP');
  assert.equal((await t.api('/auth/otp/verify', { body: { identifier: 'inv@t.tn', code: r.body.devCode } })).status, 422, 'bloqué après 5 essais');
  const again = await t.api('/auth/otp/resend', { body: { identifier: 'inv@t.tn' } });
  const c = (await t.api('/auth/otp/verify', { body: { identifier: 'inv@t.tn', code: again.body.devCode } })).cookie;
  assert.equal((await t.api('/customers/me/orders', { cookie: c })).body.items[0].id, g.id);
  assert.equal((await t.api('/customers/me', { cookie: c, method: 'PATCH', body: { firstName: 'X' }, headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await t.api('/customers/me/delete', { cookie: c, body: { password: 'motdepasse-1' } })).body.code, 'ACTIVE_OPERATIONS');
  await t.api(`/orders/${g.id}/cancel`, { cookie: c, body: {} });
  assert.equal((await t.api('/customers/me/delete', { cookie: c, body: { password: 'motdepasse-1' } })).status, 200);
  assert.equal((await t.api('/customers/me', { cookie: c })).status, 401); assert.equal((await t.em.findOneByOrFail(t.E.Order, { id: g.id })).contactPhone, '-');
});
test('back-office : tableau de bord, exports, options, contenus, limitation de débit', async () => {
  const d = await t.api('/admin/dashboard', { cookie: root }); assert.equal(d.status, 200, JSON.stringify(d.body)); assert.ok(d.body.orders > 5);
  const csv = await t.api('/admin/orders/export?format=csv', { cookie: a }); assert.match(csv.body, /Numéro;Restaurant/); assert.doesNotMatch(csv.body, /Resto B1/);
  const x = await t.api('/admin/orders/export?format=xlsx', { cookie: a }); assert.equal(x.status, 200); assert.ok(x.body.startsWith('PK'));
  assert.equal((await t.api('/admin/restaurants', { cookie: root, body: { code: 'C1', slug: 'c', name: { fr: 'C' }, address: 'x', city: 'y' } })).status, 201);
  assert.equal((await t.api('/admin/restaurants', { cookie: root, body: { code: 'C1', slug: 'c2', name: { fr: 'C' }, address: 'x', city: 'y' } })).status, 409);
  const page = { type: 'PAGE', slug: 'futur', title: { fr: 'F' }, body: { fr: 'x' }, published: true, publishAt: '2099-01-01T00:00:00Z' };
  assert.equal((await t.api('/admin/content/pages', { cookie: root, body: page })).status, 201); assert.equal((await t.api('/content/pages/futur')).status, 404, 'programmée');
  assert.equal((await t.api('/admin/coupons', { cookie: root })).body[0].code, 'CIAO10');
  const fd = new FormData(); fd.append('file', new Blob(['<script>']), 'x.png'); const up = await fetch((await t.app.getUrl()).replace('[::1]', '127.0.0.1') + '/api/v1/admin/media', { method: 'POST', headers: { cookie: root }, body: fd }); assert.equal(up.status, 422);
  const spam = await Promise.all(Array.from({ length: 14 }, () => t.api('/staff/login', { body: { email: 'z@t.tn', password: 'x' }, headers: { 'x-internal-key': '' } }))); assert.ok(spam.some((r) => r.status === 429));
});
test('temps réel et worker : notifications, expiration des impayés', async () => {
  const { tick, housekeeping } = await import('../src/worker'); const ctl = new AbortController();
  const s = await fetch((await t.app.getUrl()).replace('[::1]', '127.0.0.1') + '/api/v1/admin/stream', { headers: { cookie: a }, signal: ctl.signal }); const reader = s.body!.getReader(); let buf = '';
  await new Promise((r) => setTimeout(r, 200));
  const { body: o } = await t.order(); while (!buf.includes(o.number)) buf += new TextDecoder().decode((await reader.read()).value); ctl.abort();
  const { body: u } = await t.order({ paymentMethod: 'ONLINE' }); await t.ds.query(`UPDATE orders SET "createdAt"=now()-interval '2 hours' WHERE id=$1`, [u.id]);
  await housekeeping(t.ds); assert.equal((await t.em.findOneByOrFail(t.E.Order, { id: u.id })).status, 'CANCELLED');
  for (let i = 0; i < 12; i++) await tick(t.ds); assert.equal(await t.em.countBy(t.E.Notification, { status: 'PENDING' }), 0); assert.equal(await t.em.countBy(t.E.OutboxEvent, { status: 'PENDING' }), 0);
  assert.equal((await t.em.findBy(t.E.Notification, { template: 'otp' })).every((n) => !/\d{6}/.test(n.body)), true);
});
test('emails : mise en page, réponse au visiteur, refus définitif, code périmé', async () => {
  const { createServer } = await import('node:net'); const { tick } = await import('../src/worker'); const { createMailer, renderHtml } = await import('../src/modules/mail');
  const got: string[] = [];
  const srv = createServer((s) => {
    let data = false, buf = ''; s.on('error', () => {}); s.write('220 t\r\n');
    s.on('data', (d) => {
      buf += d;
      for (;;) {
        const end = data ? '\r\n.\r\n' : '\r\n', i = buf.indexOf(end); if (i < 0) return;
        const l = buf.slice(0, i); buf = buf.slice(i + end.length);
        if (data) { got.push(l); data = false; s.write('250 ok\r\n'); } else if (/^DATA/i.test(l)) { data = true; s.write('354 go\r\n'); } else s.write(/^RCPT.*refuse@/i.test(l) ? '550 inconnu\r\n' : '250 ok\r\n');
      }
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const mailer = createMailer({ host: '127.0.0.1', port: (srv.address() as any).port, user: '', password: '' })!;
  await t.em.save(t.E.SiteSetting, { key: 'site', value: { email: 'siege@t.tn' } } as any);
  assert.equal((await t.api('/contact', { body: { name: 'Visiteur', email: 'visiteur@t.tn', category: 'general', message: 'Bonjour, une question.' } })).status, 201);
  const put = (recipient: string, template: string, body: string) => t.em.save(t.E.Notification, t.em.create(t.E.Notification, { channel: 'EMAIL', recipient, template, subject: 'S', body }));
  const bad = await put('refuse@t.tn', 'order.ACCEPTED', 'x'), old = await put('vieux@t.tn', 'otp', 'code 123456');
  await t.ds.query(`UPDATE notifications SET "createdAt"=now()-interval '11 minutes' WHERE id=$1`, [old.id]);
  for (let i = 0; i < 3; i++) await tick(t.ds, mailer);
  mailer.close(); srv.close();
  const contact = got.find((m) => /To: siege@t\.tn/.test(m)); assert.ok(contact, 'repli sur l’email public'); assert.match(contact, /Reply-To: visiteur@t\.tn/); assert.match(contact, /text\/html/);
  const state = async (id: string) => t.em.findOneByOrFail(t.E.Notification, { id });
  assert.equal((await state(bad.id)).status, 'DEAD'); assert.equal((await state(bad.id)).attempts, 1);
  assert.equal((await state(old.id)).status, 'DEAD'); assert.equal((await state(old.id)).body, '[code masqué]'); assert.ok(!got.some((m) => /vieux@/.test(m)));
  const h = renderHtml({ template: 'order.ACCEPTED', subject: 'Commande 1 acceptée', body: '<b>x</b> Suivi : http://localhost:3000/fr/commande/1?t=a' });
  assert.match(h, /href="http:\/\/localhost:3000\/fr\/commande\/1\?t=a"/); assert.doesNotMatch(h, /<b>x/); assert.doesNotMatch(renderHtml({ template: 'order.ACCEPTED', subject: 'S', body: 'x Suivi : https://evil.example/a' }), /href=/);
});
test('recettes et formations : publication, demande d’inscription, clôture', async () => {
  const mk = (over: any) => t.api('/admin/content/pages', { cookie: root, body: { title: { fr: 'Titre' }, body: { fr: '1. x' }, published: true, ...over } });
  assert.equal((await mk({ type: 'RECIPE', slug: 'r1', details: { prepMinutes: 20, ingredients: { fr: 'a\nb' }, difficulty: 'EASY' } })).status, 201);
  assert.equal((await mk({ type: 'RECIPE', slug: 'r2', details: { difficulty: 'IMPOSSIBLE' } })).status, 400);
  assert.equal((await t.api('/admin/content/pages', { cookie: a, body: {} })).status, 403);
  const c = (await mk({ type: 'COURSE', slug: 'c1', title: { fr: 'Croissants' }, details: { startsAt: t.tomorrow(), price: 95000, full: false } })).body, old = (await mk({ type: 'COURSE', slug: 'c2', details: { startsAt: '2020-01-01T10:00:00Z' } })).body, draft = (await mk({ type: 'COURSE', slug: 'c3', published: false })).body;
  assert.deepEqual((await t.api('/content/pages?type=RECIPE')).body.map((x: any) => [x.slug, x.details.prepMinutes]), [['r1', 20]]);
  const ask = (courseId: string, over: any = {}) => t.api('/contact', { headers: { 'x-internal-key': 'test-internal' }, body: { name: 'Ali', email: 'ali@t.tn', phone: '20123456', category: 'general', message: 'Pour deux personnes', courseId, ...over } });
  assert.equal((await ask(c.id)).status, 201); const m = await t.em.findOneOrFail(t.E.Ticket, { where: { category: 'formation' }, relations: { messages: true } }); assert.equal(m.subject, 'Formation : Croissants'); assert.match(m.messages![0].body, /^Demande d’inscription : Croissants, \d\d\/\d\d\/\d{4}/);
  assert.equal((await ask(c.id, { phone: undefined })).body.code, 'PHONE_REQUIRED');
  for (const x of [old, draft]) assert.equal((await ask(x.id)).body.code, 'COURSE_CLOSED');
  await t.em.update(t.E.ContentPage, c.id, { details: { full: true } }); assert.equal((await ask(c.id)).status, 409);
});
test('plan de boutique : code Google accepté, autre source refusée', async () => {
  const save = (mapEmbed: string) => t.api(`/admin/restaurants/${t.A.id}`, { method: 'PATCH', cookie: root, body: { mapEmbed } }), u = 'https://www.google.com/maps/embed?pb=!1m18!1s0x1:0x2';
  assert.equal((await save(`<iframe src="${u}" width="600"></iframe>`)).status, 200); assert.equal((await t.api('/restaurants/a1')).body.mapEmbed, u);
  assert.equal((await save('https://evil.example/maps/embed?pb=1')).status, 400);
});
test('bannière : la remise annoncée suit l’état réel du code promo', async () => {
  const c = (await t.api('/admin/coupons', { cookie: root, body: { code: 'NOEL', label: 'Fêtes', type: 'PERCENT', value: 10, startsAt: '2020-01-01T00:00:00Z', endsAt: '2099-01-01T00:00:00Z', active: false } })).body;
  assert.equal((await t.api('/admin/content/banners', { cookie: root, body: { title: { fr: 'Fêtes' }, couponCode: 'noel', festive: true, published: true } })).status, 201);
  const shown = async () => (await t.api('/content/home')).body.banners.find((b: any) => b.title.fr === 'Fêtes');
  assert.deepEqual([(await shown()).promo, 'couponCode' in (await shown())], [null, false]);
  await t.em.update(t.E.Coupon, c.id, { active: true }); assert.equal((await shown()).promo.code, 'NOEL');
  await t.em.update(t.E.Coupon, c.id, { endsAt: new Date(Date.now() - 1000) }); assert.equal((await shown()).promo, null);
});
test('présentation du site : enregistrée, publiée, contrôlée et réversible', async () => {
  const put = (k: string, value: unknown) => t.api(`/admin/site/${k}`, { method: 'PUT', cookie: root, body: { value } }), pub = async () => (await t.api('/content/settings')).body;
  assert.equal((await put('site', { phone: '+216 1', hours: { fr: 'Tous les jours' }, contactRouting: { general: 'interne@t.tn' } })).status, 200);
  assert.equal((await put('theme', { brand: '#112233', logo: '/media/logo.png' })).status, 200); assert.equal((await put('texts', { fr: { 'nav.menu': 'Menu', 'nav.book': ' ' }, ar: {} })).status, 200);
  assert.equal((await put('home', { blocks: [{ k: 'shops', on: true, title: { fr: 'Nos adresses' } }], featured: 4 })).status, 200);
  const s = await pub(); assert.deepEqual([s.hours.fr, s.theme.brand, s.texts.fr, s.home.blocks[0].title.fr, s.contactRouting, s.messages], ['Tous les jours', '#112233', { 'nav.menu': 'Menu' }, 'Nos adresses', undefined, undefined]);
  // Couleurs et images entrent dans la feuille de style, les liens dans les pages.
  for (const [k, v] of [['theme', { brand: 'red;}' }], ['theme', { logo: 'https://evil.example/x.png' }], ['theme', { logo: '/media/a.png");x:url("' }], ['menus', { header: [{ label: { fr: 'X' }, link: 'javascript:alert(1)' }], explore: [], house: [] }], ['site', { facebook: 'http://x' }], ['home', { blocks: [{ k: 'inconnu', on: true }] }]] as const) assert.equal((await put(k, v)).status, 422, `${k} ${JSON.stringify(v)}`);
  assert.equal((await put('seed.recipes', {})).status, 404); assert.equal((await t.api('/admin/site/theme', { method: 'PUT', body: { value: {} } })).status, 401);
  assert.equal((await t.api('/admin/site/theme', { method: 'DELETE', cookie: root })).status, 200); assert.equal((await pub()).theme, undefined);
});
test('messages clients : texte modifiable, code et variables protégés', async () => {
  const put = (value: unknown) => t.api('/admin/site/messages', { method: 'PUT', cookie: root, body: { value } });
  assert.equal((await put({ otp: { fr: ['Code', 'Voici votre code.'] } })).body.code, 'MISSING_CODE'); assert.equal((await put({ 'order.ACCEPTED': { fr: ['X', '{secret}'] } })).body.code, 'BAD_VARIABLE');
  assert.equal((await put({ 'order.PENDING_ACCEPTANCE': { fr: ['Bien reçu {number}', 'Merci {name}. {url}'] } })).status, 200);
  const o = await t.order({ contactEmail: 'msg@t.tn' }); assert.equal(o.status, 201); const n = await t.em.findOneByOrFail(t.E.Notification, { recipient: 'msg@t.tn', template: 'order.PENDING_ACCEPTANCE' }); assert.match(n.subject!, /^Bien reçu /); assert.match(n.body, /^Merci /);
  assert.equal((await t.api('/admin/site/messages', { method: 'DELETE', cookie: root })).status, 200);
});
test('pages : blocs libres sur une nouvelle page et sur les pages du site', async () => {
  const mk = (over: any) => t.api('/admin/content/pages', { cookie: root, body: { type: 'PAGE', slug: 'coffrets', title: { fr: 'Coffrets' }, published: true, ...over } }), blocks = [{ type: 'text', title: { fr: 'Bonjour' } }, { type: 'faq', items: [{ q: { fr: 'Q' }, a: { fr: 'R' } }] }];
  assert.equal((await mk({})).body.code, 'EMPTY_PAGE'); assert.equal((await mk({ slug: 'carte', blocks })).body.code, 'SLUG_RESERVED');
  for (const b of [{ type: 'script' }, { type: 'button', link: 'javascript:alert(1)' }, { type: 'gallery', images: ['https://evil.example/a.png'] }, { type: 'timeline', steps: [{ when: ' ' }] }]) assert.equal((await mk({ blocks: [b] })).status, 400, JSON.stringify(b));
  const p = await mk({ blocks }); assert.equal(p.status, 201); const r = await t.api('/content/pages/coffrets'); assert.deepEqual(r.body.blocks.map((b: any) => b.type), ['text', 'faq']); assert.equal(r.body.blocks[1].items[0].a.fr, 'R');
  const put = (value: unknown) => t.api('/admin/site/pages', { method: 'PUT', cookie: root, body: { value } }); assert.equal((await put({ carte: { blocks: [{ type: 'inconnu' }] } })).status, 422);
  assert.equal((await put({ carte: { seoTitle: { fr: 'Notre carte' }, blocks } })).status, 200); assert.equal((await t.api('/content/settings')).body.pages.carte.blocks.length, 2);
  await t.api('/admin/site/pages', { method: 'DELETE', cookie: root });
});

test('service client : demande, réponse, relance, clôture, avis et cloisonnement', async () => {
  const mail = (template: string) => t.em.find(t.E.Notification, { where: { template }, order: { createdAt: 'DESC' } });
  const r = (await t.api('/contact', { body: { name: 'Sami', email: 'sami@t.tn', category: 'general', message: 'Bonjour, mon fils est allergique aux amandes.' } })).body; assert.match(r.number, /^D-\d{6}$/);
  assert.match((await mail('ticket.received'))[0].body, new RegExp(`/fr/demande/${r.id}\\?t=${r.token}$`));
  assert.equal((await t.api(`/tickets/${r.id}`)).status, 404); assert.equal((await t.api(`/tickets/${r.id}?token=faux`)).status, 404); assert.equal((await t.api(`/tickets/${r.id}?token=${r.token}`)).body.messages.length, 1);
  // Une demande générale n'appartient à aucune boutique : seule l'équipe centrale la voit.
  assert.equal((await t.api(`/admin/tickets/${r.id}`, { cookie: a })).status, 403); assert.equal((await t.api('/admin/tickets', { cookie: compta })).status, 403);
  const d = (await t.api(`/admin/tickets/${r.id}`, { cookie: root })).body; assert.deepEqual([d.hint.priority, d.token, d.viewers], ['URGENT', undefined, undefined]);
  const say = (body: any, cookie = root) => t.api(`/admin/tickets/${r.id}/messages`, { cookie, body });
  await say({ message: 'Vérifier la recette', internal: true }); assert.equal((await t.api(`/tickets/${r.id}?token=${r.token}`)).body.messages.length, 1);
  const x = (await say({ message: 'La tarte aux fraises convient.' })).body; assert.equal(x.status, 'WAITING'); assert.ok(x.firstReplyAt); assert.match((await mail('ticket.reply'))[0].body, /La tarte aux fraises convient/);
  assert.equal((await t.api(`/tickets/${r.id}/rating`, { body: { token: r.token, rating: 5 } })).status, 409);
  assert.equal((await t.api(`/tickets/${r.id}/messages`, { body: { token: r.token, message: 'Et le mille-feuille ?' } })).body.status, 'OPEN');
  assert.equal((await say({ message: 'Oui aussi.', resolve: true })).body.status, 'RESOLVED');
  assert.equal((await t.api(`/tickets/${r.id}/rating`, { body: { token: r.token, rating: 4, comment: 'Rapide' } })).body.rating, 4);
  const s = (await t.api('/admin/tickets/stats', { cookie: root })).body; assert.equal(s.period.rating, 4); assert.ok(s.period.firstReply >= 0);
  // Présence : la seconde personne voit la première.
  await t.api(`/admin/tickets/${r.id}/presence`, { cookie: root, body: { typing: true } }); assert.deepEqual((await t.api(`/admin/tickets/${r.id}/presence`, { cookie: root, body: {} })).body, []);
});
test('service client : problème sur une commande, délais, affectation et anonymisation', async () => {
  const cookie = await t.customer('client-sav@t.tn'), o = (await t.order({}, cookie)).body, ask = (over: any, c?: string) => t.api('/contact', { cookie: c, body: { name: 'Ali', email: 'client-sav@t.tn', category: 'general', message: 'Il manque un article dans la boîte.', ...over } });
  assert.equal((await ask({ orderId: o.id })).status, 404); assert.equal((await ask({ orderId: o.id, token: 'faux' })).status, 404);
  const boss = await t.em.findOneByOrFail(t.E.StaffUser, { email: 'root@t.tn' }), agent = await t.em.findOneByOrFail(t.E.StaffUser, { email: 'a@t.tn' }), conf = { hours: { NORMAL: 4, URGENT: 1 }, assign: { commande: boss.id }, canned: [], words: { URGENT: [], HIGH: [] } };
  assert.equal((await t.api('/admin/tickets/settings', { method: 'PUT', cookie: a, body: conf })).status, 403); assert.equal((await t.api('/admin/tickets/settings', { method: 'PUT', cookie: root, body: { ...conf, assign: { commande: agent.id } } })).body.code, 'BAD_ASSIGNEE');
  assert.equal((await t.api('/admin/tickets/settings', { method: 'PUT', cookie: root, body: conf })).status, 200);
  const r = (await ask({ orderId: o.id }, cookie)).body, row = await t.em.findOneByOrFail(t.E.Ticket, { id: r.id }); assert.deepEqual([row.category, row.restaurantId, row.assigneeId, Math.round((+row.dueAt! - +row.createdAt) / 36e5)], ['commande', t.A.id, boss.id, 4]);
  assert.equal((await t.api(`/admin/tickets/${r.id}`, { cookie: b })).status, 403); assert.equal((await t.api(`/admin/tickets/${r.id}`, { cookie: a })).body.client.orders[0].number, o.number);
  assert.equal((await t.api(`/admin/tickets/${r.id}`, { method: 'PATCH', cookie: a, body: { assigneeId: agent.id } })).body.assigneeId, agent.id); assert.equal((await t.api(`/admin/tickets/${r.id}`, { method: 'PATCH', cookie: a, body: { restaurantId: t.B.id } })).status, 403);
  await t.em.update(t.E.Ticket, r.id, { dueAt: new Date(Date.now() - 1000) }); const { housekeeping } = await import('../src/worker'); await housekeeping(t.ds); await housekeeping(t.ds);
  assert.equal(await t.em.countBy(t.E.Notification, { template: 'staff.ticket_late', recipient: 'a@t.tn' }), 1); assert.equal((await t.api('/admin/tickets?view=late', { cookie: a })).body.total, 1);
  assert.equal((await t.api('/customers/me/tickets', { cookie })).body.total, 1);
  await t.setStatus(o.id, 'REJECTED', a, { reason: 'Test' }); assert.equal((await t.api('/customers/me/delete', { cookie, body: { password: 'motdepasse-1' } })).status, 200);
  const gone = await t.em.findOneOrFail(t.E.Ticket, { where: { id: r.id }, relations: { messages: true } }); assert.deepEqual([gone.name, gone.email, gone.messages![0].body], ['Client supprimé', null, '[anonymisé]']);
});
test('parcours client : entrée unique, accord, conditions, pause, heures d’envoi et désinscription', async () => {
  const { enrolCustomers, advanceJourneys } = await import('../src/modules/journeys'), { DateTime } = await import('luxon'), noon = DateTime.now().setZone('Africa/Tunis').plus({ days: 1 }).set({ hour: 12 });
  const save = (steps: any, over: any = {}, id = '') => t.api(`/admin/journeys${id && `/${id}`}`, { method: id ? 'PUT' : 'POST', cookie: root, body: { name: 'Après commande', trigger: 'order.completed', steps, ...over } });
  assert.equal((await t.api('/admin/journeys', { cookie: a })).status, 403);
  for (const s of [[{ type: 'email', subject: { fr: 'x' }, text: { fr: '' } }], [{ type: 'email', subject: { fr: 'x' }, text: { fr: 'x' }, coupon: 'INCONNU' }], [{ type: 'email', subject: { fr: 'x' }, text: { fr: 'x' }, link: 'javascript:alert(1)' }], [{ type: 'wait', days: 0 }], [{ type: 'pirate' }]]) assert.equal((await save(s)).status, 422, JSON.stringify(s));
  const mail = (id: string, fr: string) => ({ id, type: 'email', subject: { fr }, text: { fr: 'Bonjour {prenom}, merci de votre visite chez {boutique}.' }, link: '/carte', cta: { fr: 'Commander' } });
  const j = (await save([mail('merci1', 'Merci'), { id: 'attente', type: 'wait', days: 3 }, { id: 'cond01', type: 'if', cond: 'ordered', yes: [{ id: 'tache1', type: 'task', text: { fr: 'Appeler' } }], no: [mail('relance', 'On vous attend')] }])).body;
  assert.equal((await t.api(`/admin/journeys/${j.id}/active`, { method: 'PATCH', cookie: root, body: { active: true } })).body.active, true);
  const yes = await t.customer('oui@t.tn'), no = await t.customer('non@t.tn'); await t.api('/customers/me', { method: 'PATCH', cookie: yes, body: { marketingEmail: true } });
  for (const c of [yes, no]) { const o = (await t.order({}, c)).body; assert.equal((await complete(o.id)).status, 200); }
  const sent = (r: string) => t.em.find(t.E.Notification, { where: { template: 'journey', recipient: r }, order: { createdAt: 'ASC' } }), runs = () => t.em.countBy(t.E.JourneyRun, { journeyId: j.id });
  await enrolCustomers(t.ds); await enrolCustomers(t.ds); assert.equal(await runs(), 2);
  // En pause, chacun garde sa place ; la nuit, le message attend le matin.
  await t.em.update(t.E.Journey, j.id, { active: false }); await advanceJourneys(t.ds, noon); assert.equal((await sent('oui@t.tn')).length, 0); await t.em.update(t.E.Journey, j.id, { active: true });
  await advanceJourneys(t.ds, noon.set({ hour: 23 })); assert.equal((await sent('oui@t.tn')).length, 0);
  await advanceJourneys(t.ds, noon.plus({ days: 1 })); const [m] = await sent('oui@t.tn'); assert.match(m.body, /^Bonjour Ali, merci de votre visite chez Resto A1\.\n\n→ Commander : http:\/\/localhost:3000\/fr\/carte\n\nNe plus recevoir/); assert.equal((await sent('non@t.tn')).length, 0);
  const { renderHtml } = await import('../src/modules/mail'), html = renderHtml(m); assert.match(html, />Commander<\/a>/); assert.match(html, /desabonnement\?id=/); assert.doesNotMatch(html, /→/);
  await advanceJourneys(t.ds, noon.plus({ days: 5 })); assert.deepEqual((await sent('oui@t.tn')).map((x) => x.subject), ['Merci', 'On vous attend']); assert.equal(await t.em.countBy(t.E.JourneyRun, { journeyId: j.id, status: 'DONE' }), 2);
  const l = (await t.api('/admin/journeys', { cookie: root })).body.items.find((x: any) => x.id === j.id); assert.equal(l.stats.entered, 2); assert.deepEqual(l.logs.filter((x: any) => x.step === 'merci1').map((x: any) => [x.result, x.n]).sort(), [['no_consent', 1], ['sent', 1]]);
  const q = m.body.match(/\?(id=\S+)$/)![1]; assert.equal((await t.api(`/journeys/unsubscribe?${q}x`, { method: 'POST' })).status, 404); assert.equal((await t.api(`/journeys/unsubscribe?${q}`, { method: 'POST' })).status, 200);
  assert.equal((await t.em.findOneByOrFail(t.E.Customer, { email: 'oui@t.tn' })).marketingEmail, false);
  assert.equal((await t.api(`/admin/journeys/${j.id}`, { method: 'DELETE', cookie: root })).status, 409);
  // Activer « client inactif » n'écrit pas aux anciens clients.
  const old = (await save([mail('retour', 'Revenez')], { trigger: 'customer.inactive', inactiveDays: 30 })).body; await t.api(`/admin/journeys/${old.id}/active`, { method: 'PATCH', cookie: root, body: { active: true } });
  await t.ds.query(`UPDATE orders SET "completedAt"=now()-interval '90 days' WHERE "customerId"=(SELECT id FROM customers WHERE email='oui@t.tn')`); await t.ds.query(`UPDATE orders SET "completedAt"=now()-interval '30 days'-interval '1 second' WHERE "customerId"=(SELECT id FROM customers WHERE email='non@t.tn')`);
  await t.em.update(t.E.Journey, old.id, { activatedAt: new Date(Date.now() - 60_000) }); await enrolCustomers(t.ds); const non = await t.em.findOneByOrFail(t.E.Customer, { email: 'non@t.tn' });
  assert.deepEqual((await t.em.findBy(t.E.JourneyRun, { journeyId: old.id })).map((x) => x.customerId), [non.id]);
});
test('analyses : comparaison, tableau croisé, objectifs, suggestions et cloisonnement', async () => {
  const get = (p: string, cookie = root) => t.api(`/admin/insights${p}`, { cookie });
  assert.equal((await get('', compta)).status, 403); assert.equal((await get(`?restaurantId=${t.A.id}`, b)).status, 403); assert.equal((await get('?from=2020-01-01&to=2026-01-01')).status, 422);
  const o = await get(''); assert.equal(o.status, 200, JSON.stringify(o.body)); assert.ok(o.body.now.completed > 0); assert.equal(o.body.before.orders, 0);
  const p = await get('/pivot?row=shop&col=mode&metric=sales'); assert.equal(p.status, 200, JSON.stringify(p.body)); const sum = p.body.rows.reduce((x: number, r: any) => x + r.total, 0); assert.equal(sum, o.body.now.sales);
  for (const r of ['day', 'month', 'weekday', 'hour', 'payment', 'sector', 'category', 'product']) for (const m of ['sales', 'orders', 'qty']) assert.equal((await get(`/pivot?row=${r}&col=shop&metric=${m}`)).status, 200, r + m);
  assert.equal((await get('/pivot?row=pirate&metric=sales')).status, 400); assert.match((await get('/pivot?row=shop&metric=sales&format=csv')).body, /Resto A1/);
  const f = await get('/forecast'); assert.equal(f.status, 200, JSON.stringify(f.body)); assert.equal(f.body.shops[0].days[0].orders, null, 'trop peu d’historique');
  const month = o.body.to.slice(0, 7), set = (amount: number | null, cookie = root) => t.api('/admin/insights/targets', { method: 'PUT', cookie, body: { month, items: [{ restaurantId: t.A.id, amount }] } });
  assert.equal((await set(1000, a)).status, 403); const x = (await set(5_000_000)).body.items.find((i: any) => i.id === t.A.id); assert.equal(x.target, 5_000_000); assert.ok(x.sales > 0);
  assert.deepEqual((await get('/targets', b)).body.items.map((i: any) => i.id), [t.B.id]); assert.equal((await set(null)).body.items.find((i: any) => i.id === t.A.id).target, null);
  assert.deepEqual((await t.api(`/suggestions?restaurantId=${t.B.id}&ids=${t.both.id}`)).body, []); assert.deepEqual((await t.api('/suggestions?restaurantId=x&ids=y')).body, []);
});
