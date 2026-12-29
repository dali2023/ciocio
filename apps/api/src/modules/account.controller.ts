import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags, PartialType } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import * as argon2 from 'argon2';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { randomInt } from 'node:crypto';
import type { Request, Response } from 'express';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { config } from '../config';
import { closeSession, Cust, CUSTOMER_COOKIE, CustomerOnly, openSession, revokeSessions, sha } from '../common/auth';
import { NormEmail, NormPhone, paged, PageQuery, PHONE, phone as normPhone } from '../common/dto';
import { AppError, bad, conflict, notFound } from '../common/errors';
import { audit } from '../common/events';
import { Customer, CustomerAddress, LoyaltyAccount, LoyaltyProgram, LoyaltyReward, LoyaltyTransaction, Order, OrderStatus, OtpCode, Reservation, ReservationStatus, Restaurant, JourneyRun, Ticket } from '../entities';
import { notify } from './notify';
import { publicOrder, publicReservation } from './public.controller';

const AUTH = { default: { limit: 10, ttl: 60_000 } };
class PasswordDto { @ApiProperty({ minLength: 8 }) @IsString() @MinLength(8) @MaxLength(128) password: string }
class RegisterDto extends PasswordDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) firstName: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(80) lastName: string;
  @ApiPropertyOptional() @NormEmail() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @NormPhone() @IsOptional() @Matches(PHONE, { message: 'Numéro de téléphone invalide.' }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() marketing?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsIn(['fr', 'ar', 'en']) locale?: string;
}
class IdentifierDto { @ApiProperty({ description: 'Email ou téléphone' }) @IsString() @MaxLength(200) identifier: string }
class LoginDto extends IdentifierDto { @ApiProperty() @IsString() @MaxLength(128) password: string }
class VerifyDto extends IdentifierDto { @ApiProperty() @Matches(/^\d{6}$/) code: string }
class ResetDto extends VerifyDto { @ApiProperty() @IsString() @MinLength(8) @MaxLength(128) password: string }
class ProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(80) firstName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(1) @MaxLength(80) lastName?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['fr', 'ar', 'en']) locale?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() marketingEmail?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() marketingSms?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() favoriteRestaurantId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(200) @IsUUID(undefined, { each: true }) favoriteProductIds?: string[];
}
class AddressBookDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(60) label: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(250) line: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(120) sector: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) details?: string;
  @ApiPropertyOptional() @IsOptional() @IsLatitude() lat?: number;
  @ApiPropertyOptional() @IsOptional() @IsLongitude() lng?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDefault?: boolean;
}
class AddressPatchDto extends PartialType(AddressBookDto) {}

const DUMMY = argon2.hash('ciao-ciao-dummy');
const by = (id: string) => (id.includes('@') ? { email: id.trim().toLowerCase() } : { phone: phoneOf(id) });
/** Sans canal d'envoi, mieux vaut le dire que promettre un code qui n'arrivera pas. */
function assertChannel(ch: 'EMAIL' | 'SMS') {
  if (config.demoMode || (ch === 'EMAIL' ? config.smtp.host : config.smsWebhookUrl)) return;
  throw new AppError(503, 'CHANNEL_OFF', ch === 'SMS' ? 'L’envoi de SMS n’est pas disponible. Utilisez une adresse email.' : 'L’envoi d’emails n’est pas disponible pour le moment. Contactez la boutique.');
}
const channelOf = (id: string) => (id.includes('@') ? 'EMAIL' as const : 'SMS' as const);
const phoneOf = (v: string) => normPhone(v) as string;

@ApiTags('Compte client')
@Controller('api/v1')
export class AccountController {
  constructor(private db: DataSource) {}
  private get em() { return this.db.manager; }

  private async sendOtp(em: EntityManager, c: Customer, purpose: 'VERIFY' | 'RESET', channel: 'EMAIL' | 'SMS') {
    const recent = await em.createQueryBuilder(OtpCode, 'o').where('o."customerId"=:id AND o."createdAt" > now() - interval \'1 hour\'', { id: c.id }).getCount();
    if (recent >= 5) throw new AppError(429, 'OTP_LIMIT', 'Trop de codes demandés. Réessayez dans une heure.');
    const code = String(randomInt(100000, 1000000));
    await em.update(OtpCode, { customerId: c.id, usedAt: IsNull() }, { usedAt: new Date() });
    await em.insert(OtpCode, { customerId: c.id, purpose, channel, codeHash: sha(c.id + code), expiresAt: new Date(Date.now() + 600_000) });
    await notify(em, channel === 'EMAIL' ? { email: c.email, locale: c.locale } : { phone: c.phone, locale: c.locale }, 'otp', { code }, 'customer', c.id);
    return { channel, ...(config.demoMode ? { devCode: code } : {}) };
  }
  private async checkOtp(identifier: string, code: string, purpose: 'VERIFY' | 'RESET') {
    const fail = () => bad('BAD_OTP', 'Code invalide ou expiré.');
    const c = await this.em.findOneBy(Customer, by(identifier));
    const o = c && (await this.em.findOne(OtpCode, { where: { customerId: c.id, purpose, usedAt: IsNull() }, order: { createdAt: 'DESC' } }));
    if (!c || !o || o.expiresAt < new Date()) throw fail();
    // Incrément atomique avant comparaison : 5 essais au plus, même en parallèle.
    const up = await this.em.createQueryBuilder().update(OtpCode).set({ attempts: () => 'attempts + 1' }).where('id=:id AND attempts < 5 AND "usedAt" IS NULL', { id: o.id }).execute();
    if (!up.affected || o.codeHash !== sha(c.id + code)) throw fail();
    const used = await this.em.createQueryBuilder().update(OtpCode).set({ usedAt: new Date() }).where('id=:id AND "usedAt" IS NULL', { id: o.id }).execute();
    if (!used.affected) throw fail();
    return { c, channel: o.channel };
  }
  private profile(c: Customer) { const { passwordHash, ...p } = c; return p; }

  @Post('auth/register') @Throttle(AUTH) async register(@Body() d: RegisterDto) {
    if (!d.email && !d.phone) throw bad('CONTACT_REQUIRED', 'Indiquez un email ou un téléphone.');
    assertChannel(d.email ? 'EMAIL' : 'SMS');
    const hash = await argon2.hash(d.password);
    return this.db.transaction(async (em) => {
      const found = await em.find(Customer, { where: [...(d.email ? [{ email: d.email }] : []), ...(d.phone ? [{ phone: d.phone }] : [])] });
      if (found.some((c) => c.status !== 'PENDING')) throw conflict('ACCOUNT_EXISTS', 'Un compte existe déjà avec ces coordonnées. Connectez-vous ou réinitialisez votre mot de passe.');
      const [reuse, ...others] = found;
      if (others.length) await em.delete(Customer, { id: In(others.map((x) => x.id)) });
      const c = await em.save(Customer, em.create(Customer, {
        ...(reuse ? { id: reuse.id } : {}), firstName: d.firstName, lastName: d.lastName, email: d.email ?? null, phone: d.phone ?? null, passwordHash: hash, status: 'PENDING', locale: d.locale ?? 'fr',
        marketingEmail: !!d.marketing, marketingSms: !!d.marketing, consentAt: d.marketing ? new Date() : null,
      }));
      return this.sendOtp(em, c, 'VERIFY', d.email ? 'EMAIL' : 'SMS');
    });
  }
  @Post('auth/otp/verify') @HttpCode(200) @Throttle(AUTH) async verify(@Body() d: VerifyDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { c, channel } = await this.checkOtp(d.identifier, d.code, 'VERIFY');
    return this.db.transaction(async (em) => {
      Object.assign(c, { status: 'ACTIVE' }, channel === 'EMAIL' ? { emailVerified: true } : { phoneVerified: true });
      await em.save(c);
      // Rattache les opérations faites en invité avec la coordonnée vérifiée, sans dupliquer le client.
      const where = channel === 'EMAIL' ? { contactEmail: c.email!, customerId: IsNull() } : { contactPhone: c.phone!, customerId: IsNull() };
      await em.update(Order, where, { customerId: c.id }); await em.update(Reservation, where, { customerId: c.id });
      await openSession(em, res, req, 'CUSTOMER', c.id);
      return this.profile(c);
    });
  }
  @Post('auth/otp/resend') @HttpCode(200) @Throttle(AUTH) async resend(@Body() d: IdentifierDto) {
    assertChannel(channelOf(d.identifier));
    const c = await this.em.findOneBy(Customer, { ...by(d.identifier), status: 'PENDING' });
    return c ? this.sendOtp(this.em, c, 'VERIFY', d.identifier.includes('@') ? 'EMAIL' : 'SMS') : { channel: d.identifier.includes('@') ? 'EMAIL' : 'SMS' };
  }
  @Post('auth/login') @HttpCode(200) @Throttle(AUTH) async login(@Body() d: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const c = await this.em.createQueryBuilder(Customer, 'c').addSelect('c.passwordHash').where(by(d.identifier)).getOne();
    const ok = await argon2.verify(c?.passwordHash ?? (await DUMMY), d.password);
    if (!c || !ok || (c.status !== 'ACTIVE' && c.status !== 'PENDING')) throw new AppError(401, 'BAD_CREDENTIALS', 'Identifiants incorrects.');
    if (c.status === 'PENDING') throw new AppError(403, 'NOT_VERIFIED', 'Votre compte doit être vérifié avec le code reçu.');
    await openSession(this.em, res, req, 'CUSTOMER', c.id);
    return this.profile(c);
  }
  @Post('auth/logout') @HttpCode(200) async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) { await closeSession(this.em, req, res, CUSTOMER_COOKIE); return { ok: true }; }
  @Post('auth/password/forgot') @HttpCode(200) @Throttle(AUTH) async forgot(@Body() d: IdentifierDto) {
    assertChannel(channelOf(d.identifier));
    const c = await this.em.findOneBy(Customer, { ...by(d.identifier), status: 'ACTIVE' }), channel = d.identifier.includes('@') ? 'EMAIL' as const : 'SMS' as const;
    return c ? this.sendOtp(this.em, c, 'RESET', channel) : { channel };
  }
  @Post('auth/password/reset') @HttpCode(200) @Throttle(AUTH) async reset(@Body() d: ResetDto) {
    const { c } = await this.checkOtp(d.identifier, d.code, 'RESET');
    await this.em.update(Customer, c.id, { passwordHash: await argon2.hash(d.password) });
    await revokeSessions(this.em, 'CUSTOMER', c.id);
    return { ok: true };
  }

  @Get('customers/session') session(@Cust() c: Customer | null) { return { customer: c && this.profile(c) }; }
  @Get('customers/me') @CustomerOnly() me(@Cust() c: Customer) { return this.profile(c); }
  @Patch('customers/me') @CustomerOnly() async update(@Cust() c: Customer, @Body() d: ProfileDto) {
    if (d.marketingEmail !== undefined || d.marketingSms !== undefined) c.consentAt = new Date();
    return this.profile(await this.em.save(Customer, Object.assign(c, Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)))));
  }
  /** Anonymisation : les opérations comptables sont conservées sans donnée personnelle. */
  @Post('customers/me/delete') @HttpCode(200) @CustomerOnly() @Throttle(AUTH) async remove(@Cust() c: Customer, @Body() d: PasswordDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const full = await this.em.createQueryBuilder(Customer, 'c').addSelect('c.passwordHash').where({ id: c.id }).getOneOrFail();
    if (!(await argon2.verify(full.passwordHash!, d.password))) throw bad('BAD_CREDENTIALS', 'Mot de passe incorrect.');
    const live = await this.em.query(`SELECT 1 FROM orders WHERE "customerId"=$1 AND status NOT IN ('COMPLETED','REJECTED','CANCELLED') UNION ALL SELECT 1 FROM reservations WHERE "customerId"=$1 AND status IN ('PENDING','CONFIRMED') LIMIT 1`, [c.id]);
    if (live.length) throw conflict('ACTIVE_OPERATIONS', 'Une commande ou une réservation est encore en cours.');
    await this.db.transaction(async (em) => {
      const anon = { contactName: 'Client supprimé', contactPhone: '-', contactEmail: null };
      await em.update(Order, { customerId: c.id }, { ...anon, address: null, note: null });
      await em.update(Reservation, { customerId: c.id }, { ...anon, comment: null });
      await em.query(`UPDATE notifications SET recipient='-', body='[anonymisé]', subject=NULL WHERE ("entity"='customer' AND "entityId"=$1) OR recipient = ANY($2)`, [c.id, [c.email, c.phone].filter(Boolean)]);
      // Demandes au service client : le contenu et les emails reçus par l'équipe disparaissent, le suivi chiffré reste.
      await em.query(`UPDATE notifications SET recipient='-', body='[anonymisé]', subject=NULL WHERE "entity" IN ('contact','ticket') AND "entityId"::text IN (SELECT id::text FROM tickets WHERE "customerId"=$1)`, [c.id]);
      await em.query(`UPDATE ticket_messages SET body='[anonymisé]', name=CASE WHEN author='CLIENT' THEN 'Client supprimé' ELSE name END WHERE "ticketId" IN (SELECT id FROM tickets WHERE "customerId"=$1)`, [c.id]);
      await em.update(Ticket, { customerId: c.id }, { name: 'Client supprimé', email: null, phone: null, ratingComment: null });
      await em.delete(JourneyRun, { customerId: c.id });
      await em.query(`UPDATE coupon_redemptions SET phone='-' WHERE "customerId"=$1`, [c.id]);
      await em.delete(CustomerAddress, { customerId: c.id });
      await em.update(Customer, c.id, { firstName: 'Client', lastName: 'supprimé', email: null, phone: null, passwordHash: null, status: 'ANONYMIZED', marketingEmail: false, marketingSms: false, favoriteProductIds: [], favoriteRestaurantId: null });
      await revokeSessions(em, 'CUSTOMER', c.id);
      await audit(em, 'client', 'customer.anonymize', 'customer', c.id, null);
    });
    await closeSession(this.em, req, res, CUSTOMER_COOKIE);
    return { ok: true };
  }

  @Get('customers/me/addresses') @CustomerOnly() addresses(@Cust() c: Customer) { return this.em.find(CustomerAddress, { where: { customerId: c.id }, order: { isDefault: 'DESC', createdAt: 'ASC' } }); }
  private saveAddress(c: Customer, d: Partial<AddressBookDto>, id?: string) {
    return this.db.transaction(async (em) => {
      const a = id ? await em.findOneBy(CustomerAddress, { id, customerId: c.id }) : em.create(CustomerAddress, { customerId: c.id });
      if (!a) throw notFound('Adresse');
      if (!id && (await em.countBy(CustomerAddress, { customerId: c.id })) >= 20) throw bad('TOO_MANY', 'Nombre maximal d’adresses atteint.');
      if (d.isDefault) await em.update(CustomerAddress, { customerId: c.id }, { isDefault: false });
      return em.save(CustomerAddress, Object.assign(a, Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined))));
    });
  }
  @Post('customers/me/addresses') @CustomerOnly() addAddress(@Cust() c: Customer, @Body() d: AddressBookDto) { return this.saveAddress(c, d); }
  @Patch('customers/me/addresses/:id') @CustomerOnly() editAddress(@Cust() c: Customer, @Param('id', ParseUUIDPipe) id: string, @Body() d: AddressPatchDto) { return this.saveAddress(c, d, id); }
  @Delete('customers/me/addresses/:id') @CustomerOnly() async delAddress(@Cust() c: Customer, @Param('id', ParseUUIDPipe) id: string) { await this.em.delete(CustomerAddress, { id, customerId: c.id }); return { ok: true }; }

  @Get('customers/me/orders') @CustomerOnly() async orders(@Cust() c: Customer, @Query() q: PageQuery) {
    const [items, n] = await this.em.findAndCount(Order, { where: { customerId: c.id }, relations: { items: true, restaurant: true }, order: { createdAt: 'DESC' }, take: q.limit, skip: (q.page - 1) * q.limit });
    return paged([items.map((o) => ({ ...publicOrder(o), restaurant: { id: o.restaurant!.id, name: o.restaurant!.name, slug: o.restaurant!.slug } })), n], q);
  }
  @Get('customers/me/reservations') @CustomerOnly() async reservations(@Cust() c: Customer, @Query() q: PageQuery) {
    const [items, n] = await this.em.findAndCount(Reservation, { where: { customerId: c.id }, relations: { restaurant: true }, order: { startsAt: 'DESC' }, take: q.limit, skip: (q.page - 1) * q.limit });
    return paged([items.map((o) => ({ ...publicReservation(o), restaurant: { name: o.restaurant!.name, slug: o.restaurant!.slug, timezone: o.restaurant!.timezone } })), n], q);
  }
  /** Un solde distinct par restaurant ; aucun total global. */
  @Get('customers/me/loyalty') @CustomerOnly() async loyalty(@Cust() c: Customer) {
    const programs = await this.em.find(LoyaltyProgram, { where: { active: true }, relations: { restaurant: true } });
    const accounts = await this.em.find(LoyaltyAccount, { where: { customerId: c.id }, relations: { restaurant: true } });
    const ids = [...new Set([...programs.map((p) => p.restaurantId), ...accounts.map((a) => a.restaurantId)])];
    return Promise.all(ids.map(async (id) => {
      const a = accounts.find((x) => x.restaurantId === id), p = programs.find((x) => x.restaurantId === id);
      return {
        restaurantId: id, restaurant: (a?.restaurant ?? p?.restaurant)!.name, active: !!p, balance: a?.balance ?? 0,
        rewards: p ? await this.em.find(LoyaltyReward, { where: { restaurantId: id, active: true }, order: { points: 'ASC' } }) : [],
        transactions: a ? (await this.em.find(LoyaltyTransaction, { where: { accountId: a.id }, order: { createdAt: 'DESC' }, take: 30 })).map(({ id, type, points, reason, createdAt }) => ({ id, type, points, reason, createdAt })) : [],
      };
    }));
  }
}
