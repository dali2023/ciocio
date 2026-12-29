import { createHash, randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { EntityManager } from 'typeorm';
import * as E from './entities';

/** Dix semaines de commandes FICTIVES : sans elles, les écrans d'analyse et de prévision seraient vides en démonstration. */
export async function demoHistory(em: EntityManager) {
  const key = 'seed.demo-historique'; if (await em.existsBy(E.SiteSetting, { key })) return;
  let i = 0; const rnd = () => createHash('sha256').update(`demo${i++}`).digest().readUInt32BE() / 2 ** 32, pick = <T>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const shops = await em.find(E.Restaurant, { order: { sortOrder: 'ASC' }, take: 4 }), now = DateTime.now().setZone('Africa/Tunis').startOf('day'), hours = [8, 8, 9, 9, 9, 10, 10, 11, 12, 13, 15, 16, 16, 17, 17, 17, 18, 18, 19], names = ['Amine', 'Salma', 'Youssef', 'Ines', 'Karim', 'Nour', 'Walid', 'Rim', 'Hatem', 'Leïla'];
  const orders: any[] = [], items: any[] = [], payments: any[] = [];
  for (const [s, shop] of shops.entries()) {
    // Une quinzaine de produits par boutique, les premiers commandés bien plus souvent.
    const offers = (await em.find(E.RestaurantProduct, { where: { restaurantId: shop.id }, relations: { product: true }, order: { productId: 'ASC' } })).filter((_, k) => k % 3 === s % 3).slice(0, 15); if (!offers.length) continue;
    for (let d = 70; d >= 1; d--) {
      const day = now.minus({ days: d }), week = [0, 6, 6, 7, 7, 10, 14, 12][day.weekday], n = Math.max(1, Math.round((week / (1 + s * 0.35)) * (0.9 + rnd() * 0.2)) + (s === 0 && d === 5 ? 14 : 0));
      for (let k = 0; k < n; k++) {
        const id = randomUUID(), at = day.set({ hour: pick(hours), minute: Math.floor(rnd() * 60) }).toJSDate(), lost = rnd() < 0.05, client = Math.floor(rnd() ** 2 * 320), pickup = !shop.settings.deliveryEnabled || rnd() < 0.7;
        const lines = [...new Set(Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => offers[Math.floor(rnd() ** 2 * offers.length)]))], total = lines.reduce((a, o) => { const quantity = 1 + Math.floor(rnd() * 3), p = o.product!; items.push({ orderId: id, productId: p.id, product: { sku: p.sku, name: p.name, image: p.images[0], basePrice: o.price }, options: [], quantity, unitPrice: o.price, total: o.price * quantity }); return a + o.price * quantity; }, 0);
        orders.push({ id, createdAt: at, updatedAt: at, number: `DEMO-${String(orders.length + 1).padStart(6, '0')}`, restaurantId: shop.id, fulfillment: pickup ? 'PICKUP' : 'DELIVERY', status: lost ? 'CANCELLED' : 'COMPLETED', paymentMethod: rnd() < 0.3 && !lost ? 'ONLINE' : 'ON_RECEIPT', paymentStatus: lost ? 'CANCELLED' : 'CAPTURED', contactName: `${names[client % names.length]} (démo)`, contactPhone: `+216000${String(client).padStart(5, '0')}`, slotStart: new Date(+at + 3600_000), subtotal: total, total, handoverCode: '0000', trackingToken: randomUUID(), idempotencyKey: `demo-${id}`, requestHash: 'demo', completedAt: lost ? null : new Date(+at + 5400_000) });
        payments.push({ orderId: id, provider: 'demo', amount: total, status: lost ? 'CANCELLED' : 'CAPTURED', capturedAt: lost ? null : at });
      }
    }
  }
  for (const [C, xs] of [[E.Order, orders], [E.OrderItem, items], [E.Payment, payments]] as const) for (let k = 0; k < xs.length; k += 500) await em.insert(C as any, xs.slice(k, k + 500));
  if (!(await em.existsBy(E.SiteSetting, { key: 'support' }))) await em.insert(E.SiteSetting, { key: 'support', value: { hours: { URGENT: 2, HIGH: 8, NORMAL: 24, LOW: 72 }, canned: [
    { title: 'Article manquant', text: { fr: 'Nous sommes désolés pour cet article manquant dans votre commande. Pouvez-vous passer en boutique avec votre numéro de commande ? Nous vous le remettrons.', ar: 'نعتذر عن المنتج الناقص في طلبك. هل يمكنك المرور على المحل مع رقم الطلب؟ سنسلمه لك.' } },
    { title: 'Allergie et ingrédients', text: { fr: 'Dites-nous précisément l’allergie concernée : la boutique vérifiera la recette avant de vous répondre.', ar: 'أخبرنا بدقة عن الحساسية المعنية، وسيتحقق المحل من الوصفة قبل الرد عليك.' } },
    { title: 'Gâteau personnalisé', text: { fr: 'Pour un gâteau personnalisé, indiquez-nous la date, le nombre de parts et la boutique de retrait.', ar: 'لطلب كعكة خاصة، أخبرنا بالتاريخ وعدد الحصص ومحل الاستلام.' } }] } as any });
  await em.insert(E.SiteSetting, { key, value: { at: new Date().toISOString(), orders: orders.length } }); console.log(`Démonstration : ${orders.length} commandes fictives sur dix semaines.`);
}
