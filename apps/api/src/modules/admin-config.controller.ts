import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import * as argon2 from 'argon2';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsEnum, IsIn, IsInt, IsISO8601, IsLatitude, IsLongitude, IsNumber, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Response } from 'express';
import { DateTime, IANAZone } from 'luxon';
import sharp from 'sharp';
import { DataSource, EntityManager, EntityTarget } from 'typeorm';
import { config } from '../config';
import { Me, revokeSessions, Staff, StaffCtx } from '../common/auth';
import { I18nDto, NormEmail, paged, PageQuery } from '../common/dto';
import { bad, forbidden, notFound } from '../common/errors';
import { audit, emitDomain } from '../common/events';
import { AuditLog, Banner, Category, ContentPage, Coupon, Customer, DEFAULT_SETTINGS, DeliveryZone, Fulfillment, LoyaltyAccount, LoyaltyProgram, LoyaltyReward, LoyaltyTransaction, LoyaltyType, Notification, OptionGroup, Order, OutboxEvent, Product, ProductOption, Redirect, Reservation, Restaurant, RestaurantCategory, RestaurantClosure, RestaurantHours, RestaurantProduct, Review, Role, Service, SiteSetting, StaffUser, Ticket } from '../entities';
import { sendExport } from './export';
import { move } from './loyalty';
import { TEMPLATES } from './notify';
import { checkSection, PageBlockDto, readSections, RESERVED, Section, SECTIONS } from './site';

const Opt = () => ValidateIf((_, v) => v !== undefined && v !== null);
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/, SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Médias internes, chemins statiques ou https uniquement. */
const ASSET = /^(\/(?!\/)[\w./-]+|https:\/\/[^\s"'<>]+)$/;
const LINK = /^(\/(?!\/)[^\s"'<>]*|https:\/\/[^\s"'<>]+)$/;
const clean = <T extends object>(d: T) => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) as Partial<T>;

class RestaurantDto {
  @ApiProperty() @Matches(/^[A-Z0-9]{2,8}$/) code: string;
  @ApiProperty() @Matches(SLUG) slug: string;
  @ApiProperty() @ValidateNested() @Type(() => I18nDto) name: I18nDto;
  @ApiPropertyOptional() @Opt() @ValidateNested() @Type(() => I18nDto) description?: I18nDto | null;
  @ApiProperty() @IsString() @MaxLength(250) address: string;
  @ApiProperty() @IsString() @MaxLength(100) city: string;
  @ApiPropertyOptional() @Opt() @IsLatitude() lat?: number | null;
  @ApiPropertyOptional() @Opt() @IsLongitude() lng?: number | null;
  /** Accepte l'adresse seule ou tout le code <iframe> copié depuis Google Maps. */
  @ApiPropertyOptional() @Transform(({ value }) => (typeof value === 'string' ? (value.match(/src="([^"]+)"/)?.[1] ?? value).trim().replace(/&amp;/g, '&').replace(/'/g, '%27') || null : value))
  @Opt() @MaxLength(1000) @Matches(/^https:\/\/www\.google\.com\/maps\/embed\?pb=[^\s"<>]+$/, { message: 'Plan : collez le code « Intégrer une carte » de Google Maps.' }) mapEmbed?: string | null;
  @ApiPropertyOptional() @Opt() @IsString() @MaxLength(40) phone?: string | null;
  @ApiPropertyOptional() @Opt() @IsEmail() email?: string | null;
  @ApiPropertyOptional() @Opt() @Matches(ASSET) image?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() timezone?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: 'ACTIVE' | 'INACTIVE';
  @ApiPropertyOptional() @IsOptional() @IsInt() sortOrder?: number;
  @ApiPropertyOptional() @Opt() @IsString() @MaxLength(100) externalId?: string | null;
}
class RestaurantPatch extends PartialType(RestaurantDto) {}
class SettingsDto {
  @IsOptional() @IsBoolean() pickupEnabled?: boolean; @IsOptional() @IsBoolean() deliveryEnabled?: boolean; @IsOptional() @IsBoolean() reservationsEnabled?: boolean;
  @IsOptional() @IsBoolean() guestCheckout?: boolean; @IsOptional() @IsBoolean() payOnReceipt?: boolean; @IsOptional() @IsBoolean() payOnline?: boolean;
  @IsOptional() @IsInt() @Min(0) minOrder?: number; @IsOptional() @IsInt() @Min(0) @Max(1440) prepMinutes?: number; @IsOptional() @IsInt() @Min(5) @Max(240) slotMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1000) ordersPerSlot?: number; @IsOptional() @IsInt() @Min(0) @Max(90) orderMaxDays?: number;
  @IsOptional() @IsIn(['PENDING_ACCEPTANCE', 'ACCEPTED']) customerCancelUntil?: 'PENDING_ACCEPTANCE' | 'ACCEPTED';
  @IsOptional() @IsBoolean() requirePickupCode?: boolean; @IsOptional() @IsBoolean() requireDeliveryCode?: boolean;
  @IsOptional() @IsInt() @Min(5) @Max(240) resSlotMinutes?: number; @IsOptional() @IsInt() @Min(15) @Max(600) resDurationMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(5000) resCapacity?: number; @IsOptional() @IsInt() @Min(1) @Max(200) resMaxParty?: number;
  @IsOptional() @IsInt() @Min(0) @Max(20160) resMinLeadMinutes?: number; @IsOptional() @IsInt() @Min(0) @Max(365) resMaxDays?: number; @IsOptional() @IsInt() @Min(1) @Max(72) resReplyHours?: number;
}
class HourDto { @IsEnum(Service) service: Service; @IsInt() @Min(1) @Max(7) weekday: number; @Matches(HHMM) open: string; @Matches(HHMM) close: string }
class HoursDto { @ApiProperty({ type: [HourDto] }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => HourDto) hours: HourDto[] }
class ClosureDto { @Opt() @IsEnum(Service) service?: Service | null; @IsISO8601({ strict: true }) startsAt: string; @IsISO8601({ strict: true }) endsAt: string; @Opt() @IsString() @MaxLength(200) reason?: string | null }
class ZoneDto {
  @IsString() @MinLength(1) @MaxLength(100) name: string; @IsIn(['SECTORS', 'RADIUS', 'POLYGON']) type: 'SECTORS' | 'RADIUS' | 'POLYGON';
  @ValidateIf((o) => o.type === 'SECTORS') @IsArray() @ArrayMaxSize(500) @IsString({ each: true }) sectors?: string[];
  @ValidateIf((o) => o.type === 'RADIUS') @IsNumber() @Min(0.1) @Max(200) radiusKm?: number;
  @ValidateIf((o) => o.type === 'POLYGON') @IsArray() @ArrayMaxSize(500) polygon?: [number, number][];
  @IsInt() @Min(0) fee: number; @IsInt() @Min(0) minOrder: number; @IsInt() @Min(0) @Max(600) etaMinutes: number; @IsBoolean() active: boolean;
}
class CategoryDto {
  @Matches(SLUG) slug: string; @ValidateNested() @Type(() => I18nDto) name: I18nDto; @Opt() @IsUUID() parentId?: string | null; @Opt() @Matches(ASSET) image?: string | null;
  @IsOptional() @IsInt() sortOrder?: number; @IsOptional() @IsBoolean() active?: boolean; @Opt() @IsString() externalId?: string | null;
}
class CategoryPatch extends PartialType(CategoryDto) {}
class ProductDto {
  @IsString() @MinLength(1) @MaxLength(60) sku: string; @Matches(SLUG) slug: string; @ValidateNested() @Type(() => I18nDto) name: I18nDto;
  @Opt() @ValidateNested() @Type(() => I18nDto) description?: I18nDto | null; @IsUUID() categoryId: string;
  @IsOptional() @IsArray() @ArrayMaxSize(12) @Matches(ASSET, { each: true }) images?: string[]; @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) allergens?: string[];
  @Opt() @IsObject() nutrition?: Record<string, string> | null; @IsOptional() @IsIn(['DRAFT', 'ACTIVE', 'ARCHIVED']) status?: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  @IsOptional() @IsBoolean() featured?: boolean; @IsOptional() @IsInt() sortOrder?: number; @Opt() @IsString() externalId?: string | null;
}
class ProductPatch extends PartialType(ProductDto) {}
class OptionDto { @IsOptional() @IsUUID() id?: string; @ValidateNested() @Type(() => I18nDto) name: I18nDto; @IsInt() priceDelta: number; @IsOptional() @IsBoolean() active?: boolean }
class GroupDto {
  @IsOptional() @IsUUID() id?: string; @IsIn(['VARIANT', 'OPTION']) kind: 'VARIANT' | 'OPTION'; @ValidateNested() @Type(() => I18nDto) name: I18nDto;
  @IsInt() @Min(0) @Max(50) min: number; @IsInt() @Min(1) @Max(50) max: number; @Opt() @IsUUID() dependsOnOptionId?: string | null;
  @IsArray() @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => OptionDto) options: OptionDto[];
}
class GroupsDto { @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => GroupDto) groups: GroupDto[] }
class OfferDto {
  @IsOptional() @IsInt() @Min(0) price?: number; @IsOptional() @IsBoolean() visible?: boolean; @IsOptional() @IsBoolean() available?: boolean; @IsOptional() @IsBoolean() pickup?: boolean; @IsOptional() @IsBoolean() delivery?: boolean;
  @Opt() @IsInt() @Min(0) @Max(1440) prepMinutes?: number | null; @Opt() @IsISO8601() availableFrom?: string | null; @Opt() @IsISO8601() availableTo?: string | null;
}
class CouponDto {
  @Transform(({ value }) => String(value).trim().toUpperCase()) @Matches(/^[A-Z0-9_-]{3,30}$/) code: string; @IsString() @MaxLength(120) label: string; @IsIn(['PERCENT', 'AMOUNT']) type: 'PERCENT' | 'AMOUNT'; @IsInt() @Min(1) value: number;
  @Opt() @IsInt() @Min(1) maxDiscount?: number | null; @IsOptional() @IsInt() @Min(0) minCart?: number; @IsISO8601() startsAt: string; @IsISO8601() endsAt: string;
  @Opt() @IsInt() @Min(1) maxUses?: number | null; @Opt() @IsInt() @Min(1) maxPerCustomer?: number | null; @IsOptional() @IsUUID(undefined, { each: true }) restaurantIds?: string[];
  @IsOptional() @IsUUID(undefined, { each: true }) categoryIds?: string[]; @IsOptional() @IsUUID(undefined, { each: true }) productIds?: string[]; @Opt() @IsEnum(Fulfillment) fulfillment?: Fulfillment | null;
  @IsOptional() @IsBoolean() newCustomersOnly?: boolean; @IsOptional() @IsBoolean() stackable?: boolean; @IsOptional() @IsBoolean() active?: boolean;
}
class ProgramDto {
  @IsBoolean() active: boolean; @IsInt() @Min(1) @Max(10000) earnPoints: number; @IsInt() @Min(1) earnPer: number; @IsIn(['FLOOR', 'ROUND']) rounding: 'FLOOR' | 'ROUND'; @IsInt() @Min(0) minEligible: number; @Opt() @IsInt() @Min(1) @Max(3650) expiryDays?: number | null;
}
class RewardDto { @ValidateNested() @Type(() => I18nDto) name: I18nDto; @IsInt() @Min(1) points: number; @IsInt() @Min(1) discount: number; @IsInt() @Min(0) minCart: number; @IsBoolean() active: boolean }
class AdjustDto { @IsUUID() customerId: string; @IsUUID() restaurantId: string; @IsInt() @Min(-100000) @Max(100000) points: number; @IsString() @MinLength(3) @MaxLength(300) reason: string }
class Scheduled { @IsOptional() @IsBoolean() published?: boolean; @Opt() @IsISO8601() publishAt?: string | null; @Opt() @IsISO8601() unpublishAt?: string | null }
class DetailsDto {
  @Opt() @IsString() @MaxLength(120) specialist?: string | null;
  @Opt() @IsInt() @Min(0) @Max(2880) prepMinutes?: number | null; @Opt() @IsInt() @Min(0) @Max(2880) cookMinutes?: number | null; @Opt() @IsInt() @Min(1) @Max(200) servings?: number | null;
  @Opt() @IsIn(['EASY', 'MEDIUM', 'HARD']) difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | null; @Opt() @ValidateNested() @Type(() => I18nDto) ingredients?: I18nDto | null;
  @Opt() @Matches(SLUG) productSlug?: string | null;
  @Opt() @IsISO8601() startsAt?: string | null; @Opt() @IsInt() @Min(1) @Max(20160) durationMinutes?: number | null; @Opt() @IsString() @MaxLength(200) place?: string | null; @Opt() @IsInt() @Min(0) price?: number | null;
  @Opt() @IsInt() @Min(1) @Max(500) seats?: number | null; @Opt() @IsIn(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']) level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null; @IsOptional() @IsBoolean() full?: boolean;
}
class PageDto extends Scheduled {
  @Opt() @ValidateNested() @Type(() => DetailsDto) details?: DetailsDto | null;
  @IsIn(['PAGE', 'NEWS', 'RECIPE', 'COURSE']) type: 'PAGE' | 'NEWS' | 'RECIPE' | 'COURSE'; @Matches(SLUG) slug: string; @ValidateNested() @Type(() => I18nDto) title: I18nDto; @Opt() @ValidateNested() @Type(() => I18nDto) excerpt?: I18nDto | null;
  @Opt() @ValidateNested() @Type(() => I18nDto) body?: I18nDto | null; @Opt() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => PageBlockDto) blocks?: PageBlockDto[] | null; @Opt() @Matches(ASSET) image?: string | null; @Opt() @ValidateNested() @Type(() => I18nDto) seoDescription?: I18nDto | null;
}
function page(d: PageDto) {
  if (d.type === 'PAGE' && RESERVED.includes(d.slug)) throw bad('SLUG_RESERVED', `L’adresse /${d.slug} est déjà utilisée par le site.`);
  if (!d.body && !d.blocks?.length) throw bad('EMPTY_PAGE', 'Ajoutez un texte ou un bloc.');
  return { ...d, body: d.body ?? { fr: '' } };
}
class BannerDto extends Scheduled {
  @ValidateNested() @Type(() => I18nDto) title: I18nDto; @Opt() @ValidateNested() @Type(() => I18nDto) subtitle?: I18nDto | null; @Opt() @ValidateNested() @Type(() => I18nDto) cta?: I18nDto | null;
  @Opt() @Matches(LINK) link?: string | null; @Opt() @Matches(ASSET) image?: string | null; @IsOptional() @IsInt() sortOrder?: number;
  @Opt() @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() || null : value)) @Matches(/^[A-Z0-9_-]{3,30}$/) couponCode?: string | null; @IsOptional() @IsBoolean() festive?: boolean;
}
class RedirectDto { @Matches(/^\/[^\s]*$/) fromPath: string; @Matches(LINK) toPath: string }
class ReviewDto { @IsString() @MaxLength(100) author: string; @Opt() @IsUUID() restaurantId?: string | null; @IsInt() @Min(1) @Max(5) rating: number; @IsString() @MaxLength(1000) text: string; @IsOptional() @IsBoolean() published?: boolean }
class SectionDto { @IsObject() value: Record<string, unknown> }
class StaffDto {
  @NormEmail() @IsEmail() email: string; @IsString() @MinLength(2) @MaxLength(120) name: string; @IsEnum(Role) role: Role; @IsArray() @IsUUID(undefined, { each: true }) restaurantIds: string[];
  @IsOptional() @IsBoolean() active?: boolean; @IsOptional() @IsString() @MinLength(10) @MaxLength(128) password?: string;
}
class StaffPatch extends PartialType(StaffDto) {}

const CONTENT = { pages: [ContentPage, PageDto], banners: [Banner, BannerDto], redirects: [Redirect, RedirectDto], reviews: [Review, ReviewDto] } as const;

@ApiTags('Back-office – configuration')
@Controller('api/v1/admin')
export class AdminConfigController {
  constructor(private db: DataSource) {}
  private get em() { return this.db.manager; }
  /** Création/mise à jour journalisée d'une entité simple. */
  private async save<T extends { id: string }>(me: StaffCtx, E: EntityTarget<T>, name: string, data: any, id?: string, restaurantId: string | null = null, em: EntityManager = this.em): Promise<T> {
    const before = id ? await em.findOneBy(E, { id } as any) : null;
    if (id && !before) throw notFound();
    const snapshot = before && JSON.parse(JSON.stringify(before));
    const saved = await em.save(E, Object.assign(before ?? em.create(E), clean(data)) as any);
    await audit(em, me.actor, `${name}.${id ? 'update' : 'create'}`, name, saved.id, restaurantId, snapshot && Object.fromEntries(Object.keys(clean(data)).map((k) => [k, snapshot[k]])), clean(data));
    return saved;
  }
  private async drop(me: StaffCtx, E: EntityTarget<any>, name: string, where: any, restaurantId: string | null = null) {
    const x = await this.em.findOneBy(E, where); if (!x) throw notFound();
    await this.em.delete(E, where); await audit(this.em, me.actor, `${name}.delete`, name, x.id, restaurantId, x);
    return { ok: true };
  }

  // ——— Restaurants ———
  @Get('restaurants') @Staff() async restaurants(@Me() me: StaffCtx) {
    const rs = await this.em.find(Restaurant, { order: { sortOrder: 'ASC' } });
    return rs.filter((r) => me.global || me.restaurantIds.includes(r.id));
  }
  @Post('restaurants') @Staff('restaurants.manage') addRestaurant(@Me() me: StaffCtx, @Body() d: RestaurantDto) {
    this.zoneOk(d.timezone); return this.save(me, Restaurant, 'restaurant', { ...d, settings: DEFAULT_SETTINGS });
  }
  private zoneOk(tz?: string) { if (tz && !IANAZone.isValidZone(tz)) throw bad('BAD_TIMEZONE', 'Fuseau horaire inconnu.'); }
  @Patch('restaurants/:id') @Staff('restaurants.manage', 'restaurants.settings') editRestaurant(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: RestaurantPatch) {
    me.assert(id); this.zoneOk(d.timezone);
    if (!me.can('restaurants.manage') && (d.code || d.slug || d.status || d.timezone || d.externalId)) throw forbidden('Champ réservé au super administrateur.');
    return this.save(me, Restaurant, 'restaurant', d, id, id);
  }
  @Patch('restaurants/:id/settings') @Staff('restaurants.manage', 'restaurants.settings') async settings(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: SettingsDto) {
    me.assert(id);
    return this.db.transaction(async (em) => {
      const r = await em.findOne(Restaurant, { where: { id }, lock: { mode: 'pessimistic_write' } }); if (!r) throw notFound('Restaurant');
      return this.save(me, Restaurant, 'restaurant', { settings: { ...DEFAULT_SETTINGS, ...r.settings, ...clean(d) } }, id, id, em);
    });
  }
  @Get('restaurants/:id/operations') @Staff('restaurants.manage', 'restaurants.settings') async operations(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    me.assert(id); const w = { where: { restaurantId: id } };
    return { hours: await this.em.find(RestaurantHours, { ...w, order: { weekday: 'ASC', open: 'ASC' } }), closures: await this.em.find(RestaurantClosure, { ...w, order: { startsAt: 'DESC' } }), zones: await this.em.find(DeliveryZone, { ...w, order: { name: 'ASC' } }), disabledCategoryIds: (await this.em.findBy(RestaurantCategory, { restaurantId: id, enabled: false })).map((c) => c.categoryId) };
  }
  @Put('restaurants/:id/hours') @Staff('restaurants.manage', 'restaurants.settings') async hours(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: HoursDto) {
    me.assert(id);
    await this.db.transaction(async (em) => {
      const before = await em.findBy(RestaurantHours, { restaurantId: id });
      await em.delete(RestaurantHours, { restaurantId: id });
      if (d.hours.length) await em.insert(RestaurantHours, d.hours.map(({ service, weekday, open, close }) => ({ service, weekday, open, close, restaurantId: id })));
      await audit(em, me.actor, 'restaurant.hours', 'restaurant', id, id, before.map(({ service, weekday, open, close }) => ({ service, weekday, open, close })), d.hours);
    });
    return { ok: true };
  }
  @Post('restaurants/:id/closures') @Staff('restaurants.manage', 'restaurants.settings') closure(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: ClosureDto) {
    me.assert(id); if (new Date(d.endsAt) <= new Date(d.startsAt)) throw bad('BAD_PERIOD', 'La fin doit suivre le début.');
    return this.save(me, RestaurantClosure, 'closure', { ...d, restaurantId: id }, undefined, id);
  }
  @Delete('restaurants/:id/closures/:cid') @Staff('restaurants.manage', 'restaurants.settings') delClosure(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Param('cid', ParseUUIDPipe) cid: string) { me.assert(id); return this.drop(me, RestaurantClosure, 'closure', { id: cid, restaurantId: id }, id); }
  @Post('restaurants/:id/zones') @Staff('restaurants.manage', 'restaurants.settings') zone(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: ZoneDto) { me.assert(id); this.poly(d); return this.save(me, DeliveryZone, 'zone', { ...d, restaurantId: id }, undefined, id); }
  @Put('restaurants/:id/zones/:zid') @Staff('restaurants.manage', 'restaurants.settings') async editZone(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Param('zid', ParseUUIDPipe) zid: string, @Body() d: ZoneDto) {
    me.assert(id); this.poly(d); if (!(await this.em.existsBy(DeliveryZone, { id: zid, restaurantId: id }))) throw notFound('Zone');
    return this.save(me, DeliveryZone, 'zone', d, zid, id);
  }
  private poly(d: ZoneDto) { if (d.type === 'POLYGON' && (d.polygon!.length < 3 || d.polygon!.some((p) => !Array.isArray(p) || p.length !== 2 || p.some((n) => typeof n !== 'number' || !isFinite(n))))) throw bad('BAD_POLYGON', 'Un polygone exige au moins trois points [lat, lng].'); }
  @Delete('restaurants/:id/zones/:zid') @Staff('restaurants.manage', 'restaurants.settings') delZone(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Param('zid', ParseUUIDPipe) zid: string) { me.assert(id); return this.drop(me, DeliveryZone, 'zone', { id: zid, restaurantId: id }, id); }
  @Put('restaurants/:id/categories/:cid') @Staff('catalog.manage', 'catalog.local') async toggleCategory(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Param('cid', ParseUUIDPipe) cid: string, @Body() d: OfferDto) {
    me.assert(id); await this.em.upsert(RestaurantCategory, { restaurantId: id, categoryId: cid, enabled: d.visible !== false }, ['restaurantId', 'categoryId']);
    await audit(this.em, me.actor, 'category.toggle', 'category', cid, id, null, { enabled: d.visible !== false }); return { ok: true };
  }

  // ——— Catalogue ———
  @Get('categories') @Staff() cats() { return this.em.find(Category, { order: { sortOrder: 'ASC' } }); }
  @Post('categories') @Staff('catalog.manage') addCat(@Me() me: StaffCtx, @Body() d: CategoryDto) { return this.save(me, Category, 'category', d); }
  @Patch('categories/:id') @Staff('catalog.manage') async editCat(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: CategoryPatch) {
    for (let p = d.parentId; p;) { if (p === id) throw bad('CYCLE', 'Une catégorie ne peut pas être son propre parent.'); p = (await this.em.findOneBy(Category, { id: p }))?.parentId ?? null; }
    return this.save(me, Category, 'category', d, id);
  }
  @Delete('categories/:id') @Staff('catalog.manage') delCat(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) { return this.drop(me, Category, 'category', { id }); }
  @Get('products') @Staff('catalog.manage', 'catalog.local') async products(@Me() me: StaffCtx, @Query() q: PageQuery) {
    const qb = this.em.createQueryBuilder(Product, 'p').leftJoinAndSelect('p.category', 'c').where('true');
    if (q.q) qb.andWhere(`(p.name->>'fr' ILIKE :q OR p.sku ILIKE :q)`, { q: `%${q.q}%` });
    const [items, n] = await qb.orderBy('c.sortOrder').addOrderBy('p.sortOrder').addOrderBy('p.id').take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount();
    const scope = me.scope(q.restaurantId);
    const offers = items.length ? (await this.em.createQueryBuilder(RestaurantProduct, 'o').where('o."productId" IN (:...ids)', { ids: items.map((p) => p.id) }).getMany()).filter((o) => !scope || scope.includes(o.restaurantId)) : [];
    return paged([items.map((p) => ({ ...p, offers: offers.filter((o) => o.productId === p.id) })), n], q);
  }
  @Get('products/:id') @Staff('catalog.manage', 'catalog.local') async product(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    const p = await this.em.findOne(Product, { where: { id }, relations: { optionGroups: { options: true } } }); if (!p) throw notFound('Produit');
    p.optionGroups!.sort((a, b) => a.sortOrder - b.sortOrder).forEach((g) => g.options!.sort((a, b) => a.sortOrder - b.sortOrder));
    const scope = me.scope();
    return { ...p, offers: (await this.em.findBy(RestaurantProduct, { productId: id })).filter((o) => !scope || scope.includes(o.restaurantId)) };
  }
  @Post('products') @Staff('catalog.manage') addProduct(@Me() me: StaffCtx, @Body() d: ProductDto) { return this.save(me, Product, 'product', d); }
  @Patch('products/:id') @Staff('catalog.manage') editProduct(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: ProductPatch) { return this.save(me, Product, 'product', d, id); }
  @Put('products/:id/options') @Staff('catalog.manage') async options(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: GroupsDto) {
    for (const g of d.groups) if (g.min > g.max || g.min > g.options.filter((o) => o.active !== false).length) throw bad('BAD_GROUP', `« ${g.name.fr} » : minimum incohérent avec le maximum ou le nombre d’options.`);
    await this.db.transaction(async (em) => {
      if (!(await em.existsBy(Product, { id }))) throw notFound('Produit');
      const before = await em.find(OptionGroup, { where: { productId: id }, relations: { options: true } });
      const oldG = new Set(before.map((g) => g.id)), oldO = new Set(before.flatMap((g) => g.options!.map((o) => o.id)));
      const keepG: string[] = [], keepO: string[] = [];
      for (const [i, g] of d.groups.entries()) {
        const gid = g.id && oldG.has(g.id) ? g.id : randomUUID(); keepG.push(gid);
        await em.save(OptionGroup, em.create(OptionGroup, { id: gid, productId: id, kind: g.kind, name: g.name, min: g.min, max: g.max, sortOrder: i, dependsOnOptionId: g.dependsOnOptionId ?? null }));
        for (const [j, o] of g.options.entries()) {
          const oid = o.id && oldO.has(o.id) ? o.id : randomUUID(); keepO.push(oid);
          await em.save(ProductOption, em.create(ProductOption, { id: oid, groupId: gid, name: o.name, priceDelta: o.priceDelta, active: o.active ?? true, sortOrder: j }));
        }
      }
      for (const g of d.groups) if (g.dependsOnOptionId && !keepO.includes(g.dependsOnOptionId)) throw bad('BAD_DEPENDENCY', `« ${g.name.fr} » dépend d’une option absente de ce produit.`);
      const goneO = [...oldO].filter((x) => !keepO.includes(x)), goneG = [...oldG].filter((x) => !keepG.includes(x));
      if (goneO.length) await em.delete(ProductOption, goneO);
      if (goneG.length) await em.delete(OptionGroup, goneG);
      await audit(em, me.actor, 'product.options', 'product', id, null, before, d.groups);
    });
    return this.product(me, id);
  }
  /** Surcharge locale : prix, visibilité, disponibilité, modes, délai. */
  @Put('restaurants/:rid/products/:pid') @Staff('catalog.manage', 'catalog.local') async offer(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string, @Param('pid', ParseUUIDPipe) pid: string, @Body() d: OfferDto) {
    me.assert(rid);
    return this.db.transaction(async (em) => {
      const cur = await em.findOneBy(RestaurantProduct, { restaurantId: rid, productId: pid });
      if (!cur && d.price === undefined) throw bad('PRICE_REQUIRED', 'Un prix est requis pour proposer ce produit dans ce restaurant.');
      const o = await this.save(me, RestaurantProduct, 'offer', cur ? d : { ...d, restaurantId: rid, productId: pid }, cur?.id, rid, em);
      if (cur && d.price !== undefined) await emitDomain(em, 'PriceChanged', rid, { productId: pid, price: d.price });
      if (d.available !== undefined || d.visible !== undefined) await emitDomain(em, 'ProductAvailabilityChanged', rid, { productId: pid, available: o.available, visible: o.visible });
      return o;
    });
  }
  @Delete('restaurants/:rid/products/:pid') @Staff('catalog.manage', 'catalog.local') delOffer(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string, @Param('pid', ParseUUIDPipe) pid: string) { me.assert(rid); return this.drop(me, RestaurantProduct, 'offer', { restaurantId: rid, productId: pid }, rid); }

  @Post('media') @Staff('content.manage', 'catalog.manage', 'restaurants.settings') @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024, files: 1 } })) async media(@Me() me: StaffCtx, @UploadedFile() f?: Express.Multer.File) {
    if (!f) throw bad('FILE_REQUIRED', 'Fichier manquant.');
    // Décodage puis réencodage : seul un vrai JPEG/PNG/WebP/AVIF passe, métadonnées supprimées, nom non prédictible.
    const meta = await sharp(f.buffer, { limitInputPixels: 50_000_000 }).metadata().catch(() => null);
    if (!meta || !['jpeg', 'png', 'webp', 'heif'].includes(meta.format!)) throw bad('BAD_FILE', 'Image JPEG, PNG, WebP ou AVIF attendue.');
    const name = `${randomUUID()}.webp`; await mkdir(config.uploadDir, { recursive: true });
    await sharp(f.buffer, { limitInputPixels: 50_000_000 }).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(join(config.uploadDir, name)).catch(() => { throw bad('BAD_FILE', 'Image illisible.'); });
    await audit(this.em, me.actor, 'media.upload', 'media', name, null);
    return { url: `/media/${name}` };
  }

  // ——— Promotions ———
  private couponOk(d: Partial<CouponDto>) { if (d.type === 'PERCENT' && d.value! > 100) throw bad('BAD_VALUE', 'Pourcentage maximal : 100.'); if (new Date(d.endsAt!) <= new Date(d.startsAt!)) throw bad('BAD_PERIOD', 'La fin doit suivre le début.'); }
  @Get('coupons') @Staff('promotions.manage') coupons() { return this.db.query(`SELECT c.*, (c."maxDiscount"*1000)::int "maxDiscount", (c."minCart"*1000)::int "minCart", (SELECT count(*)::int FROM coupon_redemptions r WHERE r."couponId"=c.id AND NOT r.released) uses FROM coupons c ORDER BY c."createdAt" DESC`); }
  @Post('coupons') @Staff('promotions.manage') addCoupon(@Me() me: StaffCtx, @Body() d: CouponDto) { this.couponOk(d); return this.save(me, Coupon, 'coupon', d); }
  @Put('coupons/:id') @Staff('promotions.manage') editCoupon(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: CouponDto) { this.couponOk(d); return this.save(me, Coupon, 'coupon', d, id); }

  // ——— Fidélité ———
  @Get('loyalty/:rid') @Staff('loyalty.manage') async loyalty(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string) {
    me.assert(rid);
    return { program: await this.em.findOneBy(LoyaltyProgram, { restaurantId: rid }), rewards: await this.em.find(LoyaltyReward, { where: { restaurantId: rid }, order: { points: 'ASC' } }),
      accounts: (await this.em.find(LoyaltyAccount, { where: { restaurantId: rid }, relations: { customer: true }, order: { balance: 'DESC' }, take: 100 })).map((a) => ({ id: a.id, customerId: a.customerId, balance: a.balance, name: `${a.customer!.firstName} ${a.customer!.lastName}` })) };
  }
  @Put('loyalty/:rid') @Staff('loyalty.manage') async program(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string, @Body() d: ProgramDto) {
    me.assert(rid); const cur = await this.em.findOneBy(LoyaltyProgram, { restaurantId: rid });
    return this.save(me, LoyaltyProgram, 'loyalty_program', { ...d, expiryDays: d.expiryDays ?? null, restaurantId: rid }, cur?.id, rid);
  }
  @Post('loyalty/:rid/rewards') @Staff('loyalty.manage') addReward(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string, @Body() d: RewardDto) { me.assert(rid); return this.save(me, LoyaltyReward, 'loyalty_reward', { ...d, restaurantId: rid }, undefined, rid); }
  @Put('loyalty/:rid/rewards/:id') @Staff('loyalty.manage') async editReward(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string, @Param('id', ParseUUIDPipe) id: string, @Body() d: RewardDto) {
    me.assert(rid); if (!(await this.em.existsBy(LoyaltyReward, { id, restaurantId: rid }))) throw notFound('Récompense'); return this.save(me, LoyaltyReward, 'loyalty_reward', d, id, rid);
  }
  @Get('loyalty/:rid/accounts/:id/transactions') @Staff('loyalty.manage') async ledger(@Me() me: StaffCtx, @Param('rid', ParseUUIDPipe) rid: string, @Param('id', ParseUUIDPipe) id: string) {
    me.assert(rid); if (!(await this.em.existsBy(LoyaltyAccount, { id, restaurantId: rid }))) throw notFound('Compte'); return this.em.find(LoyaltyTransaction, { where: { accountId: id }, order: { createdAt: 'DESC' }, take: 200 });
  }
  @Post('loyalty-adjustments') @Staff('loyalty.manage') adjust(@Me() me: StaffCtx, @Body() d: AdjustDto) {
    me.assert(d.restaurantId); if (!d.points) throw bad('ZERO', 'Le mouvement ne peut pas être nul.');
    return this.db.transaction(async (em) => {
      const known = me.global || (await em.existsBy(LoyaltyAccount, { customerId: d.customerId, restaurantId: d.restaurantId })) || (await em.existsBy(Order, { customerId: d.customerId, restaurantId: d.restaurantId }));
      if (!known) throw notFound('Client');
      const m = await move(em, d.customerId, d.restaurantId, { type: LoyaltyType.ADJUST, points: d.points, reference: `adjust:${randomUUID()}`, actor: me.actor, reason: d.reason });
      await audit(em, me.actor, 'loyalty.adjust', 'customer', d.customerId, d.restaurantId, null, { points: d.points, reason: d.reason }); return m;
    });
  }

  // ——— Clients ———
  /** Un restaurant ne voit que les clients ayant commandé, réservé ou cumulé chez lui. */
  private customersQb(me: StaffCtx, q: PageQuery) {
    const qb = this.em.createQueryBuilder(Customer, 'c').where(`c.status <> 'ANONYMIZED'`), scope = me.scope(q.restaurantId);
    if (scope) qb.andWhere(`(EXISTS (SELECT 1 FROM orders o WHERE o."customerId"=c.id AND o."restaurantId"=ANY(:scope)) OR EXISTS (SELECT 1 FROM reservations r WHERE r."customerId"=c.id AND r."restaurantId"=ANY(:scope)) OR EXISTS (SELECT 1 FROM loyalty_accounts l WHERE l."customerId"=c.id AND l."restaurantId"=ANY(:scope)))`, { scope });
    if (q.q) qb.andWhere(`(c."firstName" || ' ' || c."lastName" ILIKE :q OR c.email ILIKE :q OR c.phone ILIKE :q)`, { q: `%${q.q}%` });
    return qb.orderBy('c.createdAt', 'DESC');
  }
  private cust(c: Customer) { const { favoriteProductIds, favoriteRestaurantId, ...r } = c; return r; }
  @Get('customers') @Staff('customers.read') async customers(@Me() me: StaffCtx, @Query() q: PageQuery) { const [i, n] = await this.customersQb(me, q).take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount(); return paged([i.map(this.cust), n], q); }
  @Get('customers/export') @Staff('customers.read') async exportCustomers(@Me() me: StaffCtx, @Query() q: PageQuery, @Query('format') format: string, @Res() res: Response) {
    const rows = await this.customersQb(me, q).take(20000).getMany(); await audit(this.em, me.actor, 'export.customers', 'export', null, q.restaurantId ?? null, null, { rows: rows.length });
    await sendExport(res, 'clients', format === 'xlsx' ? 'xlsx' : 'csv', ['Prénom', 'Nom', 'Email', 'Téléphone', 'Inscription', 'Marketing email', 'Marketing SMS'], rows.map((c) => [c.firstName, c.lastName, c.email, c.phone, c.createdAt.toISOString(), c.marketingEmail ? 'oui' : 'non', c.marketingSms ? 'oui' : 'non']));
  }
  @Get('customers/:id') @Staff('customers.read') async customer(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    const c = await this.customersQb(me, new PageQuery()).andWhere('c.id=:id', { id }).getOne(); if (!c) throw notFound('Client');
    const scope = me.scope(), inScope = <T extends { restaurantId: string }>(xs: T[]) => xs.filter((x) => !scope || scope.includes(x.restaurantId));
    const pick = ({ id, number, status, createdAt, restaurantId }: Order | Reservation) => ({ id, number, status, createdAt, restaurantId });
    return { ...this.cust(c), orders: inScope(await this.em.find(Order, { where: { customerId: id }, order: { createdAt: 'DESC' }, take: 100 })).map((o) => ({ ...pick(o), total: o.total })), reservations: inScope(await this.em.find(Reservation, { where: { customerId: id }, order: { createdAt: 'DESC' }, take: 100 })).map((r) => ({ ...pick(r), startsAt: r.startsAt, partySize: r.partySize })), loyalty: inScope(await this.em.findBy(LoyaltyAccount, { customerId: id })),
      tickets: (await this.em.find(Ticket, { where: { customerId: id }, order: { createdAt: 'DESC' }, take: 100 })).filter((t) => !scope || (t.restaurantId && scope.includes(t.restaurantId))).map(({ id, number, subject, status, createdAt, rating }) => ({ id, number, subject, status, createdAt, rating })),
      journeys: scope ? [] : await this.em.query(`SELECT r.id, j.name, r.status, r."createdAt" FROM journey_runs r JOIN journeys j ON j.id=r."journeyId" WHERE r."customerId"=$1 ORDER BY r."createdAt" DESC LIMIT 100`, [id]) };
  }

  // ——— Équipe ———
  private guardStaff(me: StaffCtx, role?: Role, ids?: string[]) {
    if (me.role === Role.SUPER_ADMIN) return;
    const local = [Role.RESERVATION_AGENT, Role.ORDER_AGENT, Role.PREPARER, Role.COURIER];
    if (role && !local.includes(role)) throw forbidden('Vous ne pouvez pas gérer ce rôle.');
    if (ids && (!ids.length || ids.some((i) => !me.restaurantIds.includes(i)))) throw forbidden('Ce restaurant est hors de votre périmètre.');
  }
  @Get('staff') @Staff('users.manage') async staff(@Me() me: StaffCtx) { return (await this.em.find(StaffUser, { order: { name: 'ASC' } })).filter((u) => me.role === Role.SUPER_ADMIN || u.restaurantIds.some((i) => me.restaurantIds.includes(i))); }
  @Post('staff') @Staff('users.manage') async addStaff(@Me() me: StaffCtx, @Body() { password, ...d }: StaffDto) {
    this.guardStaff(me, d.role, d.restaurantIds); if (!password) throw bad('PASSWORD_REQUIRED', 'Mot de passe initial requis.');
    const u = await this.em.save(StaffUser, this.em.create(StaffUser, { ...d, passwordHash: await argon2.hash(password) })); await audit(this.em, me.actor, 'staff.create', 'staff', u.id, null, null, d);
    const { passwordHash, ...view } = u; return view;
  }
  @Patch('staff/:id') @Staff('users.manage') async editStaff(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() { password, ...d }: StaffPatch) {
    const u = await this.em.findOneBy(StaffUser, { id }); if (!u) throw notFound('Utilisateur');
    this.guardStaff(me, u.role, u.restaurantIds); this.guardStaff(me, d.role, d.restaurantIds);
    if (id === me.id && (d.role || d.active === false)) throw bad('SELF', 'Vous ne pouvez pas modifier votre propre rôle ou vous désactiver.');
    await this.save(me, StaffUser, 'staff', d, id);
    if (password) { await this.em.update(StaffUser, id, { passwordHash: await argon2.hash(password), mustChangePassword: true }); await audit(this.em, me.actor, 'staff.password_reset', 'staff', id, null); }
    if (password || d.role || d.restaurantIds || d.active === false) await revokeSessions(this.em, 'STAFF', id);
    return { ok: true };
  }

  // ——— Contenus ———
  @Get('content/:kind') @Staff('content.manage') content(@Param('kind') k: string) { return this.em.find(this.kind(k)[0] as any, { order: { createdAt: 'DESC' } as any }); }
  private kind(k: string) { const x = (CONTENT as any)[k]; if (!x || !Object.hasOwn(CONTENT, k)) throw notFound('Type de contenu'); return x as readonly [any, any]; }
  @Post('content/pages') @Staff('content.manage') addPage(@Me() me: StaffCtx, @Body() d: PageDto) { return this.save(me, ContentPage, 'page', page(d)); }
  @Put('content/pages/:id') @Staff('content.manage') editPage(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: PageDto) { return this.save(me, ContentPage, 'page', page(d), id); }
  @Post('content/banners') @Staff('content.manage') addBanner(@Me() me: StaffCtx, @Body() d: BannerDto) { return this.save(me, Banner, 'banner', d); }
  @Put('content/banners/:id') @Staff('content.manage') editBanner(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: BannerDto) { return this.save(me, Banner, 'banner', d, id); }
  @Post('content/redirects') @Staff('content.manage') addRedirect(@Me() me: StaffCtx, @Body() d: RedirectDto) { return this.save(me, Redirect, 'redirect', d); }
  @Put('content/redirects/:id') @Staff('content.manage') editRedirect(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: RedirectDto) { return this.save(me, Redirect, 'redirect', d, id); }
  @Post('content/reviews') @Staff('content.manage') addReview(@Me() me: StaffCtx, @Body() d: ReviewDto) { return this.save(me, Review, 'review', d); }
  @Put('content/reviews/:id') @Staff('content.manage') editReview(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: ReviewDto) { return this.save(me, Review, 'review', d, id); }
  @Delete('content/:kind/:id') @Staff('content.manage') delContent(@Me() me: StaffCtx, @Param('kind') k: string, @Param('id', ParseUUIDPipe) id: string) { return this.drop(me, this.kind(k)[0], k, { id }); }
  @Get('site') @Staff('content.manage') async site() { return { ...(await readSections(this.em)), defaults: { messages: Object.fromEntries(Object.entries(TEMPLATES).filter(([k]) => k !== 'contact').map(([k, v]) => [k, { fr: v.fr, ar: v.ar }])) } }; }
  @Put('site/:section') @Staff('content.manage') async saveSite(@Me() me: StaffCtx, @Param('section') k: Section, @Body() d: SectionDto) {
    if (!SECTIONS.includes(k)) throw notFound(); const value = checkSection(k, d.value), before = await this.em.findOneBy(SiteSetting, { key: k });
    await this.em.save(SiteSetting, { key: k, value }); await audit(this.em, me.actor, 'site.update', k, null, null, before?.value, value); return { ok: true };
  }
  /** Rend à une rubrique sa présentation d'origine. */
  @Delete('site/:section') @Staff('content.manage') async resetSite(@Me() me: StaffCtx, @Param('section') k: Section) {
    if (!SECTIONS.includes(k) || k === 'site') throw notFound(); const before = await this.em.findOneBy(SiteSetting, { key: k });
    if (before) { await this.em.delete(SiteSetting, { key: k }); await audit(this.em, me.actor, 'site.reset', k, null, null, before.value, null); } return { ok: true };
  }

  // ——— Supervision ———
  @Get('audit') @Staff('audit.read') async audit(@Query() q: PageQuery) {
    const qb = this.em.createQueryBuilder(AuditLog, 'a').where('true'); if (q.restaurantId) qb.andWhere('a."restaurantId"=:r', { r: q.restaurantId }); if (q.q) qb.andWhere('(a.actor ILIKE :q OR a.action ILIKE :q OR a."entityId"=:x)', { q: `%${q.q}%`, x: q.q });
    return paged(await qb.orderBy('a.createdAt', 'DESC').take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount(), q);
  }
  @Get('integrations') @Staff('audit.read') async integrations() {
    const g = (t: string) => this.db.query(`SELECT status, count(*)::int n FROM ${t} GROUP BY 1`);
    return { outbox: await g('outbox_events'), notifications: await g('notifications'), deadEvents: await this.em.find(OutboxEvent, { where: { status: 'DEAD' }, take: 50 }), deadNotifications: (await this.em.find(Notification, { where: { status: 'DEAD' }, take: 50, order: { createdAt: 'DESC' } })).map(({ id, channel, template, error, attempts, createdAt }) => ({ id, channel, template, error, attempts, createdAt })) };
  }
  @Get('dashboard') @Staff('reports.read') async dashboard(@Me() me: StaffCtx, @Query('from') from?: string, @Query('to') to?: string, @Query('restaurantId') rid?: string, @Query('fulfillment') f?: string, @Query('paymentMethod') pm?: string, @Query('channel') ch?: string) {
    const ok = /^\d{4}-\d{2}-\d{2}$/; if (from && !ok.test(from) || to && !ok.test(to)) throw bad('INVALID_DATE', 'Date invalide.');
    const now = DateTime.now().setZone('Africa/Tunis'), p = [me.scope(rid || undefined), from ?? now.minus({ days: 29 }).toISODate(), to ?? now.toISODate()];
    const range = (t: string, c = 'createdAt') => `(${t}."${c}" AT TIME ZONE r.timezone)::date BETWEEN $2::date AND $3::date AND ($1::uuid[] IS NULL OR ${t}."restaurantId" = ANY($1))`;
    const o = `FROM orders o JOIN restaurants r ON r.id=o."restaurantId" WHERE ${range('o')} AND ($4::text IS NULL OR o.fulfillment::text=$4) AND ($5::text IS NULL OR o."paymentMethod"::text=$5) AND ($6::text IS NULL OR o.channel=$6)`, op = [...p, f || null, pm || null, ch || null];
    // Ventes = commandes terminées, nettes des remboursements effectués.
    const net = `COALESCE(sum((o.total - (SELECT pay."refundedAmount" FROM payments pay WHERE pay."orderId"=o.id))*1000) FILTER (WHERE o.status='COMPLETED'),0)::bigint`;
    const q = (s: string, a = op) => this.db.query(s, a);
    const [[t], days, byRest, byStatus, top, res, [nc]] = await Promise.all([
      q(`SELECT ${net} sales, count(*)::int orders, count(*) FILTER (WHERE o.status='COMPLETED')::int completed ${o}`),
      q(`SELECT to_char((o."createdAt" AT TIME ZONE r.timezone)::date,'YYYY-MM-DD') "day", ${net} sales, count(*)::int orders ${o} GROUP BY 1 ORDER BY 1`),
      q(`SELECT r.name->>'fr' name, ${net} sales, count(*)::int orders ${o} GROUP BY r.id ORDER BY 2 DESC`),
      q(`SELECT o.status, count(*)::int n ${o} GROUP BY 1`),
      q(`SELECT i.product->'name'->>'fr' name, sum(i.quantity)::int qty, (sum(i.total)*1000)::bigint sales FROM order_items i JOIN orders o ON o.id=i."orderId" JOIN restaurants r ON r.id=o."restaurantId" WHERE o.status='COMPLETED' AND ${o.split('WHERE ')[1]} GROUP BY 1 ORDER BY 2 DESC LIMIT 8`),
      q(`SELECT x.status, count(*)::int n, sum(x."partySize")::int covers FROM reservations x JOIN restaurants r ON r.id=x."restaurantId" WHERE ${range('x')} GROUP BY 1`, p),
      q(`SELECT count(*)::int n FROM customers c WHERE c.status='ACTIVE' AND (c."createdAt" AT TIME ZONE 'Africa/Tunis')::date BETWEEN $2::date AND $3::date AND ($1::uuid[] IS NULL OR EXISTS (SELECT 1 FROM orders o WHERE o."customerId"=c.id AND o."restaurantId"=ANY($1)))`, p),
    ]);
    const num = (xs: any[]) => xs.map((x) => ({ ...x, sales: Number(x.sales) })), sales = Number(t.sales);
    return { from: p[1], to: p[2], sales, orders: t.orders, completed: t.completed, averageBasket: t.completed ? Math.round(sales / t.completed) : 0, newCustomers: nc.n, days: num(days), restaurants: num(byRest), statuses: byStatus, topProducts: num(top), reservations: res };
  }
}
