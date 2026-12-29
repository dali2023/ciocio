import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { DeepPartial, EntityManager, EntityTarget } from 'typeorm';
import { dataSource } from './data-source';
import * as E from './entities';
import { demoHistory } from './seed-demo';
import { COURSES, demoCourses, RECIPES } from './seed-recipes';
import { BANNERS, CATEGORIES, DEMO_HOURS, DEMO_SECTORS, FESTIVE, HISTORY, MAPS, PAGES, REDIRECTS, RESTAURANTS, SITE } from './seed-data';

const demo = process.env.SEED_DEMO === 'true';
const put = <T extends object>(em: EntityManager, C: EntityTarget<T>, d: DeepPartial<T>) => em.save(C, em.create(C, d));

type Def = (typeof RESTAURANTS)[number];
async function shop(em: EntityManager, r: Def, sortOrder: number) {
  const x = await put(em, E.Restaurant, { code: r.code, slug: r.slug, name: { fr: r.fr, ar: r.ar }, address: r.address, city: r.city, lat: r.lat ?? null, lng: r.lng ?? null, mapEmbed: MAPS[r.code] ?? null, phone: r.phone, image: r.image && `/images/${r.image}.webp`, sortOrder, settings: E.DEFAULT_SETTINGS });
  for (const [weekday, open, close] of r.hours) await em.insert(E.RestaurantHours, { restaurantId: x.id, service: E.Service.OPENING, weekday, open, close });
}
async function reference(em: EntityManager) {
  for (const [i, r] of RESTAURANTS.entries()) await shop(em, r, i);
  const ids = new Map<string, string>(); let sort = 0;
  for (const [i, c] of CATEGORIES.entries()) {
    const x = await put(em, E.Category, { slug: c.slug, name: { fr: c.fr, ar: c.ar }, parentId: c.parent ? ids.get(c.parent)! : null, image: c.image ? `/images/${c.image}.webp` : null, sortOrder: i }); ids.set(c.slug, x.id);
    for (const [slug, fr, ar, featured] of c.products ?? []) await put(em, E.Product, { sku: slug.toUpperCase().slice(0, 60), slug, name: { fr, ar }, categoryId: x.id, images: [`/images/produits/${slug}.webp`], featured: !!featured, sortOrder: sort++ });
  }
  for (const p of PAGES) await put(em, E.ContentPage, { ...p, type: 'PAGE' });
  for (const [i, b] of BANNERS.entries()) await put(em, E.Banner, { ...b, sortOrder: i, published: true });
  for (const [fromPath, toPath] of REDIRECTS) await em.insert(E.Redirect, { fromPath, toPath });
  await em.save(E.SiteSetting, { key: 'site', value: SITE });
}

/** Prix, zones, capacités et fidélité FICTIFS, uniquement pour la recette. */
/** Prix fictif « au hasard » autour du prix de la catégorie (-30 % à +50 %), mais identique à chaque installation. */
export function demoPrice(sku: string, base: number) {
  const r = createHash('sha256').update(sku).digest().readUInt32BE() / 2 ** 32, step = base < 10_000 ? 100 : base < 50_000 ? 500 : 5000;
  return Math.round((base * (0.7 + 0.8 * r)) / step) * step;
}
async function demoShop(em: EntityManager, def: Def) {
  const products = await em.find(E.Product), cats = await em.find(E.Category), price = new Map(CATEGORIES.map((c) => [cats.find((x) => x.slug === c.slug)?.id, c.demoPrice]));
  const r = await em.findOneByOrFail(E.Restaurant, { code: def.code });
  r.settings = { ...E.DEFAULT_SETTINGS, pickupEnabled: true, deliveryEnabled: def.demo.delivery, reservationsEnabled: def.demo.table, payOnline: true, minOrder: 5000 }; await em.save(r);
  const services = [E.Service.PICKUP, ...(def.demo.delivery ? [E.Service.DELIVERY] : []), ...(def.demo.table ? [E.Service.RESERVATION] : [])];
  // Horaires fictifs quand la boutique n'en a pas encore.
  const hours = def.hours.length ? def.hours : DEMO_HOURS;
  if (!def.hours.length) for (const [weekday, open, close] of hours) await em.insert(E.RestaurantHours, { restaurantId: r.id, service: E.Service.OPENING, weekday, open, close });
  const full = hours[0][1] === hours[0][2];
  for (const service of services) for (const [weekday, open, close] of hours) await em.insert(E.RestaurantHours, { restaurantId: r.id, service, weekday, open: service === E.Service.RESERVATION ? '09:00' : full ? '07:00' : open, close: service === E.Service.RESERVATION ? '21:00' : full ? '23:00' : close });
  if (def.demo.delivery) await put(em, E.DeliveryZone, { restaurantId: r.id, name: 'Zone de démonstration', type: 'SECTORS', sectors: DEMO_SECTORS[def.code], fee: 4000, minOrder: 15000, etaMinutes: 45 });
  await em.insert(E.RestaurantProduct, products.filter((p) => price.get(p.categoryId)).map((p) => ({ restaurantId: r.id, productId: p.id, price: demoPrice(p.sku, price.get(p.categoryId)!) })));
  await put(em, E.LoyaltyProgram, { restaurantId: r.id, active: true, earnPoints: 1, earnPer: 1000 });
  await put(em, E.LoyaltyReward, { restaurantId: r.id, name: { fr: 'Remise de 5 DT', ar: 'تخفيض 5 دينار' }, points: 100, discount: 5000, minCart: 10000 });
}
async function demoData(em: EntityManager) {
  const cats = await em.find(E.Category), products = await em.find(E.Product);
  const parts = cats.find((c) => c.slug === 'entremets')!.id;
  for (const p of products.filter((x) => x.categoryId === parts)) {
    const size = await put(em, E.OptionGroup, { productId: p.id, kind: 'VARIANT', name: { fr: 'Taille', ar: 'الحجم' }, min: 1, max: 1, sortOrder: 0 });
    for (const [i, [fr, ar, d]] of ([['6 parts', '6 حصص', 0], ['10 parts', '10 حصص', 18000], ['14 parts', '14 حصة', 34000]] as const).entries()) await put(em, E.ProductOption, { groupId: size.id, name: { fr, ar }, priceDelta: d, sortOrder: i });
    const extra = await put(em, E.OptionGroup, { productId: p.id, kind: 'OPTION', name: { fr: 'Suppléments', ar: 'إضافات' }, min: 0, max: 2, sortOrder: 1 });
    for (const [i, [fr, ar, d]] of ([['Bougies', 'شموع', 1500], ['Plaque message', 'لوحة تهنئة', 3000]] as const).entries()) await put(em, E.ProductOption, { groupId: extra.id, name: { fr, ar }, priceDelta: d, sortOrder: i });
  }
  for (const def of RESTAURANTS) await demoShop(em, def);
  await put(em, E.Coupon, { code: 'BIENVENUE', label: 'Démo : 10 % de bienvenue', type: 'PERCENT', value: 10, maxDiscount: 10000, minCart: 10000, startsAt: new Date(), endsAt: new Date(Date.now() + 365 * 864e5), maxPerCustomer: 1, newCustomersOnly: true });
  const password = process.env.DEMO_PASSWORD || randomBytes(9).toString('base64url'), passwordHash = await argon2.hash(password), site = await em.findOneByOrFail(E.Restaurant, { code: 'ENS' });
  for (const [k, role] of [['direction', 'DIRECTION'], ['marketing', 'MARKETING'], ['boutique', 'RESTAURANT_ADMIN'], ['reservations', 'RESERVATION_AGENT'], ['commandes', 'ORDER_AGENT'], ['cuisine', 'PREPARER'], ['livreur', 'COURIER'], ['compta', 'ACCOUNTING']] as const)
    await em.insert(E.StaffUser, { email: `${k}@demo.ciaociao.tn`, name: `Démo ${k}`, role: role as E.Role, restaurantIds: ['DIRECTION', 'MARKETING', 'ACCOUNTING'].includes(role) ? [] : [site.id], passwordHash, mustChangePassword: false });
  console.log(`Données de démonstration créées. Comptes : direction|marketing|boutique|reservations|commandes|cuisine|livreur|compta@demo.ciaociao.tn — mot de passe : ${password}`);
}
/** Boutiques ouvertes après la première installation : ajoutées une seule fois, sans toucher aux autres. */
async function newShops(em: EntityManager) {
  for (const code of ['AOU']) {
    const key = `seed.shop.${code}`; if (await em.existsBy(E.SiteSetting, { key })) continue;
    const def = RESTAURANTS.find((r) => r.code === code)!;
    if (!(await em.existsBy(E.Restaurant, [{ code }, { slug: def.slug }]))) { await shop(em, def, await em.count(E.Restaurant)); if (demo) await demoShop(em, def); console.log(`Boutique ajoutée : ${def.fr}.`); }
    await em.insert(E.SiteSetting, { key, value: { at: new Date().toISOString() } });
  }
}
async function festive(em: EntityManager) {
  const key = 'seed.fetes-2026'; if (Date.now() > Date.parse(FESTIVE.until) || await em.existsBy(E.SiteSetting, { key })) return;
  for (const b of FESTIVE.banners) await put(em, E.Banner, { ...b, festive: true, published: true });
  for (const c of FESTIVE.coupons) if (!(await em.existsBy(E.Coupon, { code: c.code }))) await put(em, E.Coupon, { ...c, active: demo });
  await em.insert(E.SiteSetting, { key, value: { at: new Date().toISOString() } }); console.log(`Bannières de fin d'année publiées ; codes promo ${demo ? 'actifs (démonstration)' : 'inactifs, à valider'}.`);
}
/** « Notre histoire » passe du texte suivi à la frise, une seule fois et seulement si personne n'a retouché le texte. */
async function historyTimeline(em: EntityManager) {
  const key = 'seed.histoire-frise'; if (await em.existsBy(E.SiteSetting, { key })) return;
  const p = await em.findOneBy(E.ContentPage, { slug: 'notre-histoire' }), old = (l: 'fr' | 'ar') => HISTORY.map((x) => `## ${x.when}\n${x.text[l]}`).join('\n\n');
  const ok = !!p && !p.blocks?.length && p.body.fr.trim() === old('fr') && (p.body.ar ?? '').trim() === old('ar');
  if (ok) await em.update(E.ContentPage, { id: p.id }, { body: { fr: '' }, image: null, blocks: [{ type: 'timeline', steps: HISTORY }] } as any);
  await em.insert(E.SiteSetting, { key, value: { at: new Date().toISOString(), converted: ok } }); if (ok) console.log('Notre histoire : présentée en frise.');
}
/** Une seule fois par base, y compris lors d'une mise à jour : un contenu supprimé ensuite ne revient pas. */
async function publishOnce(em: EntityManager, key: string, items: { slug: string }[]) {
  if (await em.existsBy(E.SiteSetting, { key })) return;
  const now = Date.now(); let n = 0;
  for (const [i, p] of items.entries()) if (!(await em.existsBy(E.ContentPage, { slug: p.slug }))) { await put(em, E.ContentPage, { ...p, published: true, createdAt: new Date(now - i * 1000) } as any); n++; }
  await em.insert(E.SiteSetting, { key, value: { at: new Date(now).toISOString() } }); console.log(`${key} : ${n} contenu(s) publié(s).`);
}
dataSource.initialize().then(async (ds) => {
  await ds.transaction(async (em) => {
    if (await em.count(E.Restaurant)) { console.log('Données déjà présentes : aucune modification du catalogue.'); await newShops(em); }
    else { await reference(em); console.log('Données de référence importées.'); if (demo) await demoData(em); }
    if (demo) await demoHistory(em);
    await festive(em);
    await historyTimeline(em);
    await publishOnce(em, 'seed.recipes', RECIPES); await publishOnce(em, 'seed.courses', demo ? demoCourses() : COURSES);
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase(), password = process.env.ADMIN_PASSWORD;
    if (email && password && !(await em.existsBy(E.StaffUser, { role: E.Role.SUPER_ADMIN }))) {
      if (password.length < 10) throw new Error('ADMIN_PASSWORD : 10 caractères minimum.');
      await em.insert(E.StaffUser, { email, name: 'Super administrateur', role: E.Role.SUPER_ADMIN, passwordHash: await argon2.hash(password), mustChangePassword: true }); console.log(`Super administrateur créé : ${email} (mot de passe à changer à la première connexion).`);
    }
  });
  await ds.destroy();
}).catch((e) => { console.error(e); process.exit(1); });
