import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsInt, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { EntityManager, In } from 'typeorm';
import { Category, Coupon, Customer, DeliveryZone, Fulfillment, I18n, LoyaltyAccount, LoyaltyReward, OptionGroup, Product, Restaurant, RestaurantCategory, RestaurantProduct } from '../entities';

export class CartItemDto {
  @ApiProperty() @IsUUID() productId: string;
  @ApiProperty() @IsInt() @Min(1) @Max(50) quantity: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @IsUUID(undefined, { each: true }) optionIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}
export class AddressDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(250) line: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) sector: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) details?: string;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() lng?: number;
}
export class CartDto {
  @ApiProperty() @IsUUID() restaurantId: string;
  @ApiProperty({ enum: Fulfillment }) @IsEnum(Fulfillment) fulfillment: Fulfillment;
  @ApiProperty({ type: [CartItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => CartItemDto) items: CartItemDto[];
  @ApiPropertyOptional({ type: AddressDto }) @IsOptional() @ValidateNested() @Type(() => AddressDto) address?: AddressDto;
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() || undefined : value)) @IsString() @MaxLength(40) couponCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() rewardId?: string;
}

export type Issue = { code: string; message: string; productId?: string; line?: number };
export type Line = { productId: string; sku: string; name: I18n; image?: string; basePrice: number; options: { id: string; group: I18n; name: I18n; priceDelta: number }[]; quantity: number; unitPrice: number; total: number; note?: string; categoryId: string };
export type Quote = {
  lines: Line[]; subtotal: number; discount: number; deliveryFee: number; total: number; minOrder: number; prepMinutes: number;
  zone: DeliveryZone | null; coupon: Coupon | null; reward: LoyaltyReward | null; discountSnapshot: Record<string, unknown> | null; issues: Issue[];
};

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export function inPolygon(p: { lat: number; lng: number }, poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if (yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Zone applicable la moins chère. Rayon et polygone exigent des coordonnées. */
export function matchZone(r: Pick<Restaurant, 'lat' | 'lng'>, zones: DeliveryZone[], a: { sector: string; lat?: number | null; lng?: number | null }) {
  const geo = a.lat != null && a.lng != null ? { lat: a.lat, lng: a.lng } : null;
  return zones.filter((z) => z.active && (
    z.type === 'SECTORS' ? z.sectors.some((s) => norm(s) === norm(a.sector))
      : z.type === 'RADIUS' ? geo && r.lat != null && r.lng != null && z.radiusKm != null && distanceKm(geo, { lat: r.lat, lng: r.lng }) <= z.radiusKm
        : geo && z.polygon && z.polygon.length > 2 && inPolygon(geo, z.polygon)
  )).sort((x, y) => x.fee - y.fee)[0] ?? null;
}

export function checkOptions(groups: OptionGroup[], ids: string[]): string | null {
  const known = new Set(groups.flatMap((g) => (g.options ?? []).filter((o) => o.active).map((o) => o.id)));
  if (new Set(ids).size !== ids.length || ids.some((i) => !known.has(i))) return 'Une option choisie n’est plus proposée.';
  for (const g of groups) {
    const n = (g.options ?? []).filter((o) => ids.includes(o.id)).length;
    const applies = !g.dependsOnOptionId || ids.includes(g.dependsOnOptionId);
    if (!applies && n) return `« ${g.name.fr} » ne s’applique pas à votre choix.`;
    if (applies && (n < g.min || n > g.max)) return n < g.min ? `« ${g.name.fr} » : choisissez au moins ${g.min} option(s).` : `« ${g.name.fr} » : ${g.max} option(s) maximum.`;
  }
  return null;
}

/** Calcul serveur faisant foi : prix, options, disponibilité, zone, remise. Ne lève pas : les anomalies sont listées dans `issues`. */
export async function quote(em: EntityManager, r: Restaurant, cart: CartDto, customer: Customer | null, phone?: string): Promise<Quote> {
  const issues: Issue[] = [], add = (code: string, message: string, extra = {}) => issues.push({ code, message, ...extra });
  const pickup = cart.fulfillment === Fulfillment.PICKUP;
  if (r.status !== 'ACTIVE') add('RESTAURANT_UNAVAILABLE', 'Ce restaurant n’est pas disponible.');
  if (pickup ? !r.settings.pickupEnabled : !r.settings.deliveryEnabled) add('MODE_UNAVAILABLE', pickup ? 'Le retrait n’est pas proposé par ce restaurant.' : 'La livraison n’est pas proposée par ce restaurant.');

  const ids = [...new Set(cart.items.map((i) => i.productId))];
  const products = new Map((await em.find(Product, { where: { id: In(ids) } })).map((p) => [p.id, p]));
  const offers = new Map((await em.find(RestaurantProduct, { where: { restaurantId: r.id, productId: In(ids) } })).map((p) => [p.productId, p]));
  const groups = await em.find(OptionGroup, { where: { productId: In(ids) }, relations: { options: true }, order: { sortOrder: 'ASC' } });
  const offCats = await disabledCategories(em, r.id);
  const lines: Line[] = []; const now = new Date(); let prepMinutes = r.settings.prepMinutes;
  cart.items.forEach((it, line) => {
    const p = products.get(it.productId), o = offers.get(it.productId);
    if (!p || !o) return add('PRODUCT_UNAVAILABLE', 'Un produit n’est plus proposé par ce restaurant.', { productId: it.productId, line });
    const ok = p.status === 'ACTIVE' && o.visible && o.available && !offCats.has(p.categoryId) && (pickup ? o.pickup : o.delivery) && (!o.availableFrom || o.availableFrom <= now) && (!o.availableTo || o.availableTo > now);
    if (!ok) add('PRODUCT_UNAVAILABLE', `« ${p.name.fr} » n’est pas disponible actuellement.`, { productId: p.id, line });
    const gs = groups.filter((g) => g.productId === p.id), chosen = it.optionIds ?? [], err = checkOptions(gs, chosen);
    if (err) add('INVALID_OPTIONS', `${p.name.fr} – ${err}`, { productId: p.id, line });
    const options = gs.flatMap((g) => (g.options ?? []).filter((x) => chosen.includes(x.id)).map((x) => ({ id: x.id, group: g.name, name: x.name, priceDelta: x.priceDelta })));
    const unitPrice = Math.max(0, o.price + options.reduce((a, x) => a + x.priceDelta, 0));
    prepMinutes = Math.max(prepMinutes, o.prepMinutes ?? 0);
    lines.push({ productId: p.id, sku: p.sku, name: p.name, image: p.images[0], basePrice: o.price, options, quantity: it.quantity, unitPrice, total: unitPrice * it.quantity, note: it.note, categoryId: p.categoryId });
  });
  const subtotal = lines.reduce((a, l) => a + l.total, 0);

  let zone: DeliveryZone | null = null, minOrder = r.settings.minOrder;
  if (!pickup && cart.address) {
    zone = matchZone(r, await em.findBy(DeliveryZone, { restaurantId: r.id, active: true }), cart.address);
    if (!zone) add('OUT_OF_ZONE', 'Cette adresse n’est pas desservie par ce restaurant.');
    else minOrder = Math.max(minOrder, zone.minOrder);
  }
  if (subtotal < minOrder) add('MIN_ORDER', `Le minimum de commande est de ${minOrder / 1000} DT.`);

  let discount = 0, coupon: Coupon | null = null, reward: LoyaltyReward | null = null; let discountSnapshot: Record<string, unknown> | null = null;
  if (cart.couponCode) {
    const res = await couponDiscount(em, r, cart, lines, subtotal, customer, phone);
    if (typeof res === 'string') add('COUPON_INVALID', res);
    else { coupon = res.coupon; discount += res.amount; discountSnapshot = { coupon: { code: coupon.code, label: coupon.label, type: coupon.type, value: coupon.value, maxDiscount: coupon.maxDiscount, amount: res.amount } }; }
  }
  if (cart.rewardId) {
    const w = await em.findOneBy(LoyaltyReward, { id: cart.rewardId, restaurantId: r.id, active: true });
    const acc = customer && (await em.findOneBy(LoyaltyAccount, { customerId: customer.id, restaurantId: r.id }));
    const active = (await em.query('SELECT active FROM loyalty_programs WHERE "restaurantId"=$1', [r.id]))[0]?.active;
    if (!w || !active) add('REWARD_INVALID', 'Cette récompense n’est pas valable dans ce restaurant.');
    else if (!acc || acc.balance < w.points) add('REWARD_INVALID', 'Votre solde de points est insuffisant dans ce restaurant.');
    else if (subtotal < w.minCart) add('REWARD_INVALID', 'Le minimum de panier de cette récompense n’est pas atteint.');
    else if (coupon && !coupon.stackable) add('REWARD_INVALID', 'Ce code promo n’est pas cumulable avec une récompense.');
    else { reward = w; const amount = Math.min(w.discount, subtotal - discount); discount += amount; discountSnapshot = { ...discountSnapshot, reward: { id: w.id, name: w.name, points: w.points, amount } }; }
  }
  const deliveryFee = zone?.fee ?? 0;
  return { lines, subtotal, discount, deliveryFee, total: subtotal - discount + deliveryFee, minOrder, prepMinutes, zone, coupon, reward, discountSnapshot, issues };
}

export async function disabledCategories(em: EntityManager, restaurantId: string) {
  const off = new Set((await em.findBy(RestaurantCategory, { restaurantId, enabled: false })).map((c) => c.categoryId));
  const cats = await em.find(Category);
  for (const c of cats) if (!c.active) off.add(c.id);
  for (let changed = true; changed;) { changed = false; for (const c of cats) if (c.parentId && off.has(c.parentId) && !off.has(c.id)) { off.add(c.id); changed = true; } }
  return off;
}

async function couponDiscount(em: EntityManager, r: Restaurant, cart: CartDto, lines: Line[], subtotal: number, customer: Customer | null, phone?: string): Promise<string | { coupon: Coupon; amount: number }> {
  // Le verrou n'a d'effet que dans la transaction de commande : il sérialise les plafonds d'utilisation.
  const c = await em.findOne(Coupon, { where: { code: cart.couponCode! }, ...(em.queryRunner?.isTransactionActive ? { lock: { mode: 'pessimistic_write' as const } } : {}) });
  const now = new Date();
  if (!c || !c.active || c.startsAt > now || c.endsAt <= now) return 'Ce code promo n’est pas valide ou a expiré.';
  if (c.restaurantIds.length && !c.restaurantIds.includes(r.id)) return 'Ce code promo n’est pas valable dans ce restaurant.';
  if (c.fulfillment && c.fulfillment !== cart.fulfillment) return 'Ce code promo n’est pas valable pour ce mode de réception.';
  if (subtotal < c.minCart) return `Ce code promo exige un panier de ${c.minCart / 1000} DT minimum.`;
  const who = [customer?.id ?? null, phone ?? customer?.phone ?? null];
  if (c.maxUses != null) { const [{ n }] = await em.query('SELECT count(*)::int n FROM coupon_redemptions WHERE "couponId"=$1 AND NOT released', [c.id]); if (n >= c.maxUses) return 'Ce code promo a atteint son nombre maximal d’utilisations.'; }
  if (c.maxPerCustomer != null) { const [{ n }] = await em.query('SELECT count(*)::int n FROM coupon_redemptions WHERE "couponId"=$1 AND NOT released AND ("customerId"=$2 OR phone=$3)', [c.id, ...who]); if (n >= c.maxPerCustomer) return 'Vous avez déjà utilisé ce code promo.'; }
  if (c.newCustomersOnly) { const [{ n }] = await em.query(`SELECT count(*)::int n FROM orders WHERE status NOT IN ('REJECTED','CANCELLED') AND ("customerId"=$1 OR "contactPhone"=$2)`, who); if (n) return 'Ce code promo est réservé aux nouveaux clients.'; }
  const scoped = c.categoryIds.length + c.productIds.length > 0;
  const base = scoped ? lines.filter((l) => c.categoryIds.includes(l.categoryId) || c.productIds.includes(l.productId)).reduce((a, l) => a + l.total, 0) : subtotal;
  if (!base) return 'Ce code promo ne s’applique à aucun produit du panier.';
  let amount = c.type === 'PERCENT' ? Math.floor((base * c.value) / 100) : c.value;
  if (c.maxDiscount != null) amount = Math.min(amount, c.maxDiscount);
  return { coupon: c, amount: Math.min(amount, base) };
}
