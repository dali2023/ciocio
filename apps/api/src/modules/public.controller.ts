import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, RawBodyRequest, Req, Res } from '@nestjs/common';
import { ApiHeader, ApiProperty, ApiPropertyOptional, ApiTags, IntersectionType } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { Equals, IsEmail, IsEnum, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { DataSource, In } from 'typeorm';
import { config } from '../config';
import { Cust } from '../common/auth';
import { NormEmail, NormPhone, PHONE } from '../common/dto';
import { DateTime } from 'luxon';
import { AppError, bad, conflict, notFound } from '../common/errors';
import { Banner, Category, ContactMessage, ContentPage, Coupon, Customer, DeliveryZone, LoyaltyProgram, LoyaltyReward, OptionGroup, Order, OrderStatus, Payment, PaymentMethod, Product, Redirect, Reservation, ReservationStatus, Restaurant, RestaurantHours, RestaurantProduct, Review, Service, SiteSetting } from '../entities';
import { readSections } from './site';
import { asapSlot, isOpenNow, slots } from './availability';
import { notify } from './notify';
import { OrdersService } from './orders.service';
import { AddressDto, CartDto, disabledCategories, matchZone, quote } from './pricing';
import { onlinePaymentAvailable, provider, sign } from './providers';
import { ReservationsService } from './reservations.service';

const WRITE = { default: { limit: 20, ttl: 60_000 } };

class SlotsQuery {
  @ApiProperty() @IsUUID() restaurantId: string;
  @ApiProperty({ enum: ['PICKUP', 'DELIVERY', 'RESERVATION'] }) @IsIn(['PICKUP', 'DELIVERY', 'RESERVATION']) service: Service;
  @ApiProperty({ example: '2026-12-31' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) partySize?: number;
}
class ContactDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) contactName: string;
  @ApiProperty() @NormPhone() @Matches(PHONE, { message: 'Numéro de téléphone invalide.' }) contactPhone: string;
  @ApiPropertyOptional() @NormEmail() @IsOptional() @IsEmail() contactEmail?: string;
  @ApiPropertyOptional({ enum: ['fr', 'ar', 'en'] }) @IsOptional() @IsIn(['fr', 'ar', 'en']) locale?: string;
}
class ReservationDto extends ContactDto {
  @ApiProperty() @IsUUID() restaurantId: string;
  @ApiProperty() @IsISO8601({ strict: true }) startsAt: string;
  @ApiProperty() @IsInt() @Min(1) @Max(200) partySize: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) comment?: string;
}
class OrderDto extends IntersectionType(CartDto, ContactDto) {
  @ApiPropertyOptional({ description: 'Absent = dès que possible' }) @IsOptional() @IsISO8601({ strict: true }) slotStart?: string;
  @ApiProperty({ enum: PaymentMethod }) @IsEnum(PaymentMethod) paymentMethod: PaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
  @ApiProperty({ description: 'Total affiché au client, en millimes ; sert uniquement à détecter un changement de prix.' }) @IsInt() @Min(0) expectedTotal: number;
}
class ZoneQuery {
  @ApiProperty() @IsString() @MaxLength(120) sector: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) lat?: number;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) lng?: number;
}
class MessageDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name: string;
  @ApiProperty() @NormEmail() @IsEmail() email: string;
  @ApiPropertyOptional() @NormPhone() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiProperty({ enum: ['general', 'commande', 'reservation', 'formation', 'franchise', 'recrutement'] }) @IsIn(['general', 'commande', 'reservation', 'formation', 'franchise', 'recrutement']) category: string;
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(4000) message: string;
  @ApiPropertyOptional({ description: 'Formation demandée' }) @IsOptional() @IsUUID() courseId?: string;
  /** Piège à robots : doit rester vide. */
  @IsOptional() @Equals('') website?: string;
}
class PaymentIntentDto { @ApiProperty() @IsUUID() orderId: string; @ApiPropertyOptional() @IsOptional() @IsString() token?: string }
class TokenDto { @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) token?: string }
class SandboxDto { @ApiProperty({ enum: ['captured', 'failed'] }) @IsIn(['captured', 'failed']) result: 'captured' | 'failed' }

const same = (a: string, b?: string) => !!b && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
function assertOwner(x: { customerId: string | null; trackingToken: string } | null, c: Customer | null, token?: string) {
  if (!x || !((c && x.customerId === c.id) || same(x.trackingToken, token))) throw notFound('Élément');
}
export const publicOrder = (o: Order) => { const { trackingToken, idempotencyKey, requestHash, externalId, courierId, ...rest } = o; return rest; };
export const publicReservation = (x: Reservation) => { const { trackingToken, internalNote, ...rest } = x; return { ...rest, events: rest.events?.map(({ toStatus, createdAt }) => ({ toStatus, createdAt })) }; };
const LIVE = `published AND ("publishAt" IS NULL OR "publishAt" <= now()) AND ("unpublishAt" IS NULL OR "unpublishAt" > now())`;

@ApiTags('Public')
@Controller('api/v1')
export class PublicController {
  constructor(private db: DataSource, private orders: OrdersService, private reservations: ReservationsService) {}
  private get em() { return this.db.manager; }

  private async view(r: Restaurant) {
    const { externalId, email, settings: s, ...rest } = r;
    const hours = await this.em.find(RestaurantHours, { where: { restaurantId: r.id }, order: { weekday: 'ASC', open: 'ASC' } });
    return {
      ...rest, isOpen: await isOpenNow(this.em, r), hours: hours.map(({ service, weekday, open, close }) => ({ service, weekday, open, close })),
      services: { pickup: s.pickupEnabled, delivery: s.deliveryEnabled, reservation: s.reservationsEnabled },
      rules: { minOrder: s.minOrder, resMaxParty: s.resMaxParty, resMaxDays: s.resMaxDays, orderMaxDays: s.orderMaxDays, guestCheckout: s.guestCheckout, payOnReceipt: s.payOnReceipt, payOnline: s.payOnline && onlinePaymentAvailable() },
    };
  }
  @Get('restaurants') async list() {
    const rs = await this.em.find(Restaurant, { where: { status: 'ACTIVE' }, order: { sortOrder: 'ASC' } });
    return Promise.all(rs.map((r) => this.view(r)));
  }
  @Get('restaurants/:slug') async one(@Param('slug') slug: string) {
    const r = await this.em.findOneBy(Restaurant, { slug, status: 'ACTIVE' });
    if (!r) throw notFound('Restaurant');
    const zones = r.settings.deliveryEnabled ? await this.em.find(DeliveryZone, { where: { restaurantId: r.id, active: true }, order: { fee: 'ASC' } }) : [];
    return { ...(await this.view(r)), zones: zones.map(({ name, type, sectors, fee, minOrder, etaMinutes }) => ({ name, type, sectors, fee, minOrder, etaMinutes })) };
  }
  private async restaurant(id: string) { const r = await this.em.findOneBy(Restaurant, { id, status: 'ACTIVE' }); if (!r) throw notFound('Restaurant'); return r; }
  /** Restaurants desservant une adresse. */
  @Get('delivery/restaurants') async eligible(@Query() a: ZoneQuery) {
    const out = [];
    for (const r of await this.em.findBy(Restaurant, { status: 'ACTIVE' })) {
      if (!r.settings.deliveryEnabled) continue;
      const z = matchZone(r, await this.em.findBy(DeliveryZone, { restaurantId: r.id, active: true }), a);
      if (z) out.push({ restaurantId: r.id, slug: r.slug, name: r.name, fee: z.fee, minOrder: z.minOrder, etaMinutes: z.etaMinutes });
    }
    return out;
  }
  @Get('delivery/sectors') async sectors() {
    const rows = await this.em.query(`SELECT DISTINCT unnest(z.sectors) s FROM delivery_zones z JOIN restaurants r ON r.id=z."restaurantId" WHERE z.active AND r.status='ACTIVE' AND (r.settings->>'deliveryEnabled')::boolean ORDER BY 1`);
    return rows.map((x: any) => x.s);
  }

  @Get('categories') categories() { return this.em.find(Category, { where: { active: true }, order: { sortOrder: 'ASC' } }); }
  /** Catalogue applicable à un restaurant : uniquement ses produits visibles. */
  @Get('restaurants/:id/catalog') async catalog(@Param('id', ParseUUIDPipe) id: string) {
    const r = await this.restaurant(id), off = await disabledCategories(this.em, id), now = new Date();
    const offers = await this.em.find(RestaurantProduct, { where: { restaurantId: r.id, visible: true, product: { status: 'ACTIVE' } }, relations: { product: true } });
    const groups = offers.length ? await this.em.find(OptionGroup, { where: { productId: In(offers.map((o) => o.productId)) }, select: { id: true, productId: true, min: true } }) : [];
    const cats = (await this.categories()).filter((c) => !off.has(c.id));
    const products = offers.filter((o) => !off.has(o.product!.categoryId)).sort((a, b) => a.product!.sortOrder - b.product!.sortOrder).map((o) => ({
      ...this.product(o.product!), price: o.price, pickup: o.pickup, delivery: o.delivery, prepMinutes: o.prepMinutes, hasOptions: groups.some((g) => g.productId === o.productId),
      available: o.available && (!o.availableFrom || o.availableFrom <= now) && (!o.availableTo || o.availableTo > now),
    }));
    return { categories: cats, products };
  }
  private product(p: Product) { const { externalId, createdAt, updatedAt, status, category, optionGroups, ...rest } = p; return rest; }
  /** Catalogue de marque (tous restaurants), prix « à partir de ». */
  @Get('products') async products(@Query('featured') featured?: string) {
    const ps = await this.em.find(Product, { where: { status: 'ACTIVE', ...(featured ? { featured: true } : {}) }, relations: { category: true }, order: { sortOrder: 'ASC' } });
    const mins: { id: string; p: string; n: number }[] = await this.em.query(`SELECT rp."productId" id, (min(rp.price)*1000)::int p FROM restaurant_products rp JOIN restaurants r ON r.id=rp."restaurantId" WHERE rp.visible AND r.status='ACTIVE' GROUP BY 1`);
    const m = new Map(mins.map((x) => [x.id, Number(x.p)]));
    return ps.filter((p) => p.category!.active).map((p) => ({ ...this.product(p), priceFrom: m.get(p.id) ?? null }));
  }
  @Get('products/:id') async productDetail(@Param('id') id: string) {
    const uuid = /^[0-9a-f-]{36}$/i.test(id);
    const p = await this.em.findOne(Product, { where: { ...(uuid ? { id } : { slug: id }), status: 'ACTIVE' }, relations: { category: true, optionGroups: { options: true } } });
    if (!p) throw notFound('Produit');
    const now = new Date(); const offers = await this.em.find(RestaurantProduct, { where: { productId: p.id, visible: true, restaurant: { status: 'ACTIVE' } }, relations: { restaurant: true } });
    return {
      ...this.product(p), category: p.category,
      optionGroups: p.optionGroups!.sort((a, b) => a.sortOrder - b.sortOrder).map((g) => ({ ...g, options: g.options!.filter((o) => o.active).sort((a, b) => a.sortOrder - b.sortOrder) })),
      offers: offers.sort((a, b) => a.restaurant!.sortOrder - b.restaurant!.sortOrder).map((o) => ({ restaurantId: o.restaurantId, restaurant: o.restaurant!.name, slug: o.restaurant!.slug, price: o.price, pickup: o.pickup, delivery: o.delivery, available: o.available && (!o.availableFrom || o.availableFrom <= now) && (!o.availableTo || o.availableTo > now) })),
    };
  }

  @Get('availability/slots') async slots(@Query() q: SlotsQuery) {
    const r = await this.restaurant(q.restaurantId);
    const list = await slots(this.em, r, q.service, q.date, q.partySize ?? 1);
    const asap = q.service === Service.RESERVATION ? null : await asapSlot(this.em, r, q.service);
    return { asap: asap?.start ?? null, slots: list.map(({ remaining, ...s }) => s) };
  }
  @Post('cart/validate') @HttpCode(200) async validate(@Body() cart: CartDto, @Cust() c: Customer | null) {
    const q = await quote(this.em, await this.restaurant(cart.restaurantId), cart, c);
    return { ...q, zone: q.zone && { name: q.zone.name, etaMinutes: q.zone.etaMinutes }, coupon: q.coupon?.code ?? null, reward: q.reward?.id ?? null, discountSnapshot: undefined };
  }

  @Post('orders') @Throttle(WRITE) @ApiHeader({ name: 'Idempotency-Key', required: true })
  async order(@Body() d: OrderDto, @Cust() c: Customer | null, @Headers('idempotency-key') key?: string) {
    if (!key || !/^[\w-]{16,80}$/.test(key)) throw bad('IDEMPOTENCY_KEY_REQUIRED', 'En-tête Idempotency-Key manquant ou invalide.');
    const o = await this.orders.create(d, c, key);
    return { ...publicOrder(o), trackingToken: o.trackingToken };
  }
  private async loadOrder(id: string, c: Customer | null, token?: string) {
    const o = await this.em.findOne(Order, { where: { id }, relations: { items: true, events: true, restaurant: true } });
    assertOwner(o, c, token);
    return o!;
  }
  @Get('orders/:id') async getOrder(@Param('id', ParseUUIDPipe) id: string, @Cust() c: Customer | null, @Query('token') token?: string) {
    const o = await this.loadOrder(id, c, token), r = o.restaurant!;
    return {
      ...publicOrder(o), restaurant: { id: r.id, name: r.name, slug: r.slug, phone: r.phone, address: r.address, city: r.city, timezone: r.timezone },
      events: o.events!.sort((a, b) => +a.createdAt - +b.createdAt).map(({ toStatus, createdAt, reason }) => ({ toStatus, createdAt, reason: toStatus === 'REJECTED' || toStatus === 'CANCELLED' ? reason : null })),
      canCancel: o.status === 'SUBMITTED' || o.status === 'PENDING_ACCEPTANCE' || (o.status === 'ACCEPTED' && r.settings.customerCancelUntil === 'ACCEPTED'),
    };
  }
  @Post('orders/:id/cancel') @HttpCode(200) async cancelOrder(@Param('id', ParseUUIDPipe) id: string, @Body() d: TokenDto, @Cust() c: Customer | null) {
    await this.loadOrder(id, c, d.token);
    return publicOrder(await this.orders.transition(id, OrderStatus.CANCELLED, { actor: 'client', reason: 'Annulée par le client', customer: true }));
  }

  @Post('reservations') @Throttle(WRITE) async reserve(@Body() d: ReservationDto, @Cust() c: Customer | null) {
    const x = await this.reservations.create(d, c);
    return { ...publicReservation(x), trackingToken: x.trackingToken };
  }
  private async loadReservation(id: string, c: Customer | null, token?: string) {
    const x = await this.em.findOne(Reservation, { where: { id }, relations: { events: true, restaurant: true } });
    assertOwner(x, c, token); return x!;
  }
  @Get('reservations/:id') async getReservation(@Param('id', ParseUUIDPipe) id: string, @Cust() c: Customer | null, @Query('token') token?: string) {
    const x = await this.loadReservation(id, c, token), r = x.restaurant!;
    return { ...publicReservation(x), restaurant: { name: r.name, slug: r.slug, phone: r.phone, address: r.address, city: r.city, timezone: r.timezone } };
  }
  @Post('reservations/:id/cancel') @HttpCode(200) async cancelReservation(@Param('id', ParseUUIDPipe) id: string, @Body() d: TokenDto, @Cust() c: Customer | null) {
    await this.loadReservation(id, c, d.token);
    return publicReservation(await this.reservations.transition(id, ReservationStatus.CANCELLED_BY_CUSTOMER, { actor: 'client', check: () => {} }));
  }

  @Post('payments/intent') @HttpCode(200) @Throttle(WRITE) async intent(@Body() d: PaymentIntentDto, @Cust() c: Customer | null) { return this.orders.intent(await this.loadOrder(d.orderId, c, d.token)); }
  @Post('payments/webhook/:provider') @HttpCode(200) webhook(@Param('provider') name: string, @Req() req: RawBodyRequest<Request>) {
    if (!req.rawBody) throw bad('BAD_EVENT', 'Corps manquant.');
    return this.orders.webhook(name, provider(name).verifyWebhook(req.rawBody, req.headers as any));
  }
  /** Recette uniquement (DEMO_MODE) : simule la décision de la banque via un webhook signé. */
  @Post('payments/sandbox/:ref') @HttpCode(200) async sandbox(@Param('ref') ref: string, @Body() d: SandboxDto) {
    const p = provider('sandbox'), pay = await this.em.findOneBy(Payment, { provider: 'sandbox', externalRef: ref });
    if (!pay) throw notFound('Paiement');
    const raw = Buffer.from(JSON.stringify({ eventId: randomUUID(), type: d.result, externalRef: ref, amount: pay.amount })), ts = Date.now();
    return this.orders.webhook('sandbox', p.verifyWebhook(raw, { 'x-timestamp': ts, 'x-signature': sign(raw, ts) }));
  }

  @Get('restaurants/:id/loyalty/rules') async loyalty(@Param('id', ParseUUIDPipe) id: string) {
    const p = await this.em.findOneBy(LoyaltyProgram, { restaurantId: id, active: true });
    if (!p) return { active: false, rewards: [] };
    const rewards = await this.em.find(LoyaltyReward, { where: { restaurantId: id, active: true }, order: { points: 'ASC' } });
    return { active: true, earnPoints: p.earnPoints, earnPer: p.earnPer, minEligible: p.minEligible, expiryDays: p.expiryDays, rewards: rewards.map(({ id, name, points, discount, minCart }) => ({ id, name, points, discount, minCart })) };
  }

  // ——— Contenus ———
  @Get('content/home') async home() {
    const banners = await this.em.createQueryBuilder(Banner, 'b').where(LIVE).orderBy('b."sortOrder"').getMany(), codes = banners.flatMap((b) => b.couponCode ?? []);
    const promos = codes.length ? await this.em.createQueryBuilder(Coupon, 'c').where(`c.code IN (:...codes) AND c.active AND c."startsAt" <= now() AND c."endsAt" > now() AND (c."maxUses" IS NULL OR c."maxUses" > (SELECT count(*) FROM coupon_redemptions r WHERE r."couponId" = c.id AND NOT r.released))`, { codes }).getMany() : [];
    return {
      banners: banners.map(({ couponCode, ...b }) => { const c = promos.find((x) => x.code === couponCode); return { ...b, promo: c ? { code: c.code, type: c.type, value: c.value, maxDiscount: c.maxDiscount, minCart: c.minCart, endsAt: c.endsAt } : null }; }),
      news: await this.em.createQueryBuilder(ContentPage, 'p').where(`type='NEWS' AND ${LIVE}`).orderBy('p."createdAt"', 'DESC').limit(3).getMany(),
      reviews: await this.em.find(Review, { where: { published: true }, order: { createdAt: 'DESC' }, take: 6 }),
    };
  }
  @Get('content/pages') pages(@Query('type') type?: string) {
    return this.em.createQueryBuilder(ContentPage, 'p').select(['p.id', 'p.slug', 'p.title', 'p.excerpt', 'p.image', 'p.type', 'p.details', 'p.createdAt', 'p.updatedAt']).where(LIVE)
      .andWhere(type ? 'p.type = :type' : 'true', { type }).orderBy('p."createdAt"', 'DESC').getMany();
  }
  @Get('content/pages/:slug') async page(@Param('slug') slug: string) {
    const p = await this.em.createQueryBuilder(ContentPage, 'p').where(`slug = :slug AND ${LIVE}`, { slug }).getOne();
    if (!p) throw notFound('Page');
    return p;
  }
  @Get('content/redirect') async redirect(@Query('path') path: string) { return (await this.em.findOneBy(Redirect, { fromPath: String(path) }))?.toPath ? { to: (await this.em.findOneBy(Redirect, { fromPath: String(path) }))!.toPath } : { to: null }; }
  @Get('content/settings') async settings() {
    const { site, ...rest } = await readSections(this.em, ['site', 'theme', 'home', 'menus', 'pages', 'texts']), { contactRouting, ...pub } = site ?? {}; return { ...pub, ...rest, demo: config.demoMode };
  }
  @Post('contact') @Throttle({ default: { limit: 5, ttl: 60_000 } }) async contact(@Body() { website, courseId, ...d }: MessageDto) {
    if (courseId) {
      const c = await this.em.createQueryBuilder(ContentPage, 'p').where(`p.id = :id AND type='COURSE' AND ${LIVE}`, { id: courseId }).getOne(), at = c?.details?.startsAt;
      if (!c || c.details?.full || (at && new Date(at) < new Date())) throw conflict('COURSE_CLOSED', 'Les inscriptions à cette formation sont closes.');
      if (!d.phone) throw bad('PHONE_REQUIRED', 'Indiquez un téléphone pour que nous puissions confirmer votre place.');
      d.category = 'formation';
      d.message = `Demande d’inscription : ${c.title.fr}${at ? `, ${DateTime.fromISO(at).setZone('Africa/Tunis').toFormat('dd/MM/yyyy HH:mm')}` : ''}\n\n${d.message}`;
    }
    const s = (await this.em.findOneBy(SiteSetting, { key: 'site' }))?.value as any;
    await this.db.transaction(async (em) => {
      const m = await em.save(ContactMessage, em.create(ContactMessage, d));
      const to = s?.contactRouting?.[d.category] || s?.contactRouting?.general || s?.email;
      if (to) await notify(em, { email: to }, 'contact', { ...d, phone: d.phone ?? '' }, 'contact', m.id);
    });
    return { ok: true };
  }
  @Get('health') async health() { try { await this.db.query('SELECT 1'); return { status: 'ok' }; } catch { throw new AppError(503, 'DB_DOWN', 'Base de données indisponible.'); } }
}
