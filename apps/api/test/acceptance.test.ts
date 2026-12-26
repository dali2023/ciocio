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
  assert.equal((await ask(c.id)).status, 201); const m = await t.em.findOneByOrFail(t.E.ContactMessage, { category: 'formation' }); assert.match(m.message, /^Demande d’inscription : Croissants, \d\d\/\d\d\/\d{4}/);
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
