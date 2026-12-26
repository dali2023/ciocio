process.env.NODE_ENV = 'test'; process.env.DEMO_MODE = 'true'; process.env.PAYMENT_WEBHOOK_SECRET = 'test-secret-0123456789'; process.env.INTERNAL_KEY = 'test-internal'; process.env.PUBLIC_URL = 'http://localhost:3000';
process.env.UPLOAD_DIR = '/tmp/ciao-test-uploads';
const base = process.env.TEST_DATABASE_URL ?? 'postgres://ciao:ciao@localhost:5432/ciao_test';
process.env.DATABASE_URL = base;
import * as argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { Client } from 'pg';
import type { DataSource } from 'typeorm';

export async function boot() {
  const u = new URL(base), name = u.pathname.slice(1); if (!/test/.test(name)) throw new Error('Base de test attendue');
  u.pathname = '/postgres'; const c = new Client({ connectionString: u.toString() }); await c.connect();
  await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`); await c.query(`CREATE DATABASE "${name}"`); await c.end();
  const { dataSource } = await import('../src/data-source'); const E = await import('../src/entities'); const { createApp } = await import('../src/main');
  const ds: DataSource = await dataSource.initialize(); await ds.runMigrations();
  const em = ds.manager, settings = { ...E.DEFAULT_SETTINGS, pickupEnabled: true, deliveryEnabled: true, reservationsEnabled: true, payOnline: true, prepMinutes: 0, ordersPerSlot: 100, resCapacity: 10, resMinLeadMinutes: 0 };
  const mk = async (code: string) => {
    const r = await em.save(E.Restaurant, em.create(E.Restaurant, { code, slug: code.toLowerCase(), name: { fr: `Resto ${code}` }, address: 'Rue', city: 'Tunis', lat: 36.8, lng: 10.18, settings }));
    for (const service of Object.values(E.Service)) for (let weekday = 1; weekday <= 7; weekday++) await em.insert(E.RestaurantHours, { restaurantId: r.id, service, weekday, open: '00:00', close: '00:00' });
    await em.insert(E.DeliveryZone, { restaurantId: r.id, name: 'Z', type: 'SECTORS', sectors: ['La Marsa'], fee: 3000, minOrder: 0, active: true });
    await em.insert(E.LoyaltyProgram, { restaurantId: r.id, active: true, earnPoints: 1, earnPer: 1000 });
    return r;
  };
  const A = await mk('A1'), B = await mk('B1');
  const cat = await em.save(E.Category, em.create(E.Category, { slug: 'pizza', name: { fr: 'Pizza' } }));
  const prod = async (sku: string, offers: [string, number][]) => { const p = await em.save(E.Product, em.create(E.Product, { sku, slug: sku.toLowerCase(), name: { fr: sku }, categoryId: cat.id })); for (const [restaurantId, price] of offers) await em.insert(E.RestaurantProduct, { restaurantId, productId: p.id, price }); return p; };
  const both = await prod('MARGHERITA', [[A.id, 12500], [B.id, 14000]]), onlyB = await prod('LASAGNE', [[B.id, 18000]]);
  const g = await em.save(E.OptionGroup, em.create(E.OptionGroup, { productId: both.id, kind: 'VARIANT', name: { fr: 'Taille' }, min: 1, max: 1 }));
  const small = await em.save(E.ProductOption, em.create(E.ProductOption, { groupId: g.id, name: { fr: 'M' }, priceDelta: 0 })), large = await em.save(E.ProductOption, em.create(E.ProductOption, { groupId: g.id, name: { fr: 'L' }, priceDelta: 4250 }));
  const passwordHash = await argon2.hash('motdepasse-1');
  const staff = (email: string, role: any, restaurantIds: string[]) => em.insert(E.StaffUser, { email, name: email, role, restaurantIds, passwordHash, mustChangePassword: false });
  await staff('root@t.tn', 'SUPER_ADMIN', []); await staff('a@t.tn', 'RESTAURANT_ADMIN', [A.id]); await staff('b@t.tn', 'RESTAURANT_ADMIN', [B.id]); await staff('prep@t.tn', 'PREPARER', [A.id]); await staff('compta@t.tn', 'ACCOUNTING', []);
  const app = await createApp(); await app.listen(0); const url = `http://127.0.0.1:${(app.getHttpServer().address() as any).port}/api/v1`;
  type Opt = { cookie?: string; body?: any; headers?: Record<string, string>; method?: string; internal?: boolean };
  const api = async (path: string, o: Opt = {}) => {
    const r = await fetch(url + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers: { 'x-internal-key': 'test-internal', ...(o.body ? { 'content-type': 'application/json' } : {}), ...(o.cookie ? { cookie: o.cookie } : {}), ...o.headers }, body: o.body && (typeof o.body === 'string' ? o.body : JSON.stringify(o.body)) });
    const text = await r.text(); let json: any; try { json = JSON.parse(text); } catch { json = text; }
    return { status: r.status, body: json, cookie: r.headers.getSetCookie().map((x) => x.split(';')[0]).join('; '), headers: r.headers };
  };
  const login = async (email: string) => (await api('/staff/login', { body: { email, password: 'motdepasse-1' } })).cookie;
  const customer = async (email: string, phone?: string) => {
    const r = await api('/auth/register', { body: { firstName: 'Ali', lastName: 'Test', email, phone, password: 'motdepasse-1' } });
    return (await api('/auth/otp/verify', { body: { identifier: email, code: r.body.devCode } })).cookie;
  };
  const tomorrow = (h = 12) => DateTime.now().setZone('Africa/Tunis').plus({ days: 1 }).set({ hour: h, minute: 0, second: 0, millisecond: 0 }).toUTC().toISO()!;
  const orderBody = (over: any = {}) => ({ restaurantId: A.id, fulfillment: 'PICKUP', items: [{ productId: both.id, quantity: 2, optionIds: [large.id] }], paymentMethod: 'ON_RECEIPT', contactName: 'Ali', contactPhone: '20123456', slotStart: tomorrow(), expectedTotal: 33500, ...over });
  const order = (over: any = {}, cookie?: string, key: string = randomUUID()) => api('/orders', { body: orderBody(over), cookie, headers: { 'idempotency-key': key } });
  const resa = (over: any = {}) => api('/reservations', { body: { restaurantId: A.id, startsAt: tomorrow(20), partySize: 6, contactName: 'Ali', contactPhone: '20123456', ...over } });
  const setStatus = (id: string, status: string, cookie: string, extra: any = {}) => api(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status, ...extra }, cookie });
  return { app, ds, em, E, api, login, customer, order, resa, setStatus, tomorrow, orderBody, A, B, both, onlyB, small, large, close: async () => { await app.close(); if (ds.isInitialized) await ds.destroy(); } };
}
