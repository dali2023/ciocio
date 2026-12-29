import { Body, Controller, Get, HttpCode, MessageEvent, OnModuleDestroy, OnModuleInit, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, Sse, Injectable, Logger } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import * as argon2 from 'argon2';
import { Type } from 'class-transformer';
import { IsEnum, IsIn, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { DateTime } from 'luxon';
import { Client } from 'pg';
import { filter, interval, map, merge, Observable, Subject } from 'rxjs';
import { DataSource, SelectQueryBuilder } from 'typeorm';
import { config } from '../config';
import { closeSession, Me, openSession, Permission, revokeSessions, ROLE_PERMISSIONS, Staff, StaffCtx, STAFF_COOKIE } from '../common/auth';
import { paged, PageQuery } from '../common/dto';
import { AppError, bad, conflict, forbidden, notFound } from '../common/errors';
import { audit, OpsEvent } from '../common/events';
import { Fulfillment, Order, OrderStatus as S, Payment, PaymentMethod, PaymentStatus, Refund, Reservation, ReservationStatus as R, Restaurant, Role, StaffUser } from '../entities';
import { sendExport } from './export';
import { OrdersService } from './orders.service';
import { ReservationsService } from './reservations.service';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
class LoginDto { @ApiProperty() @IsString() @MaxLength(200) email: string; @ApiProperty() @IsString() @MaxLength(128) password: string }
class PwdDto { @ApiProperty() @IsString() @MaxLength(128) current: string; @ApiProperty() @IsString() @MinLength(10) @MaxLength(128) password: string }
class OrdersQuery extends PageQuery {
  @ApiPropertyOptional({ description: 'Statuts séparés par des virgules' }) @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsEnum(Fulfillment) fulfillment?: Fulfillment;
  @ApiPropertyOptional() @IsOptional() @IsEnum(PaymentMethod) paymentMethod?: PaymentMethod;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) channel?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DAY) to?: string;
}
class ExportQuery extends OrdersQuery { @ApiPropertyOptional({ enum: ['csv', 'xlsx'] }) @IsOptional() @IsIn(['csv', 'xlsx']) format?: 'csv' | 'xlsx' }
class StatusDto {
  @ApiProperty({ enum: S }) @IsEnum(S) status: S;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) code?: string;
}
class CourierDto { @ApiProperty() @IsOptional() @IsUUID() courierId: string | null }
class ResStatusDto {
  @ApiProperty({ enum: R }) @IsEnum(R) status: R;
  @ApiPropertyOptional({ description: 'Motif interne' }) @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @ApiPropertyOptional({ description: 'Message transmis au client' }) @IsOptional() @IsString() @MaxLength(300) message?: string;
}
class ResEditDto {
  @ApiPropertyOptional() @IsOptional() @IsISO8601({ strict: true }) startsAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(200) partySize?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) internalNote?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) message?: string;
}
class RefundDto { @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) amount?: number; @ApiProperty() @IsString() @MinLength(3) @MaxLength(300) reason: string }

/** Relie les notifications PostgreSQL (NOTIFY ops) aux flux SSE ; fonctionne avec plusieurs instances API. */
@Injectable()
export class OpsBus implements OnModuleInit, OnModuleDestroy {
  events = new Subject<OpsEvent>(); private client?: Client; private stopped = false; private log = new Logger('OpsBus');
  async onModuleInit() { await this.connect(); }
  private async connect() {
    if (this.stopped) return;
    const c = new Client({ connectionString: config.databaseUrl }); this.client = c;
    let retried = false; const retry = () => { if (!retried && !this.stopped) { retried = true; c.end().catch(() => {}); setTimeout(() => this.connect(), 3000); } };
    c.on('error', (e) => { this.log.warn(e.message); retry(); }); c.on('end', retry);
    c.on('notification', (m) => this.events.next(JSON.parse(m.payload!)));
    try { await c.connect(); await c.query('LISTEN ops'); } catch (e: any) { this.log.warn(e.message); retry(); }
  }
  async onModuleDestroy() { this.stopped = true; await this.client?.end().catch(() => {}); }
}
const DUMMY = argon2.hash('ciao-ciao-dummy');

@ApiTags('Back-office – opérations')
@Controller('api/v1/admin')
export class AdminOpsController {
  constructor(private db: DataSource, private orders: OrdersService, private reservations: ReservationsService, private bus: OpsBus) {}
  private get em() { return this.db.manager; }

  // Connexion interne : routes sans permission mais limitées en débit.
  @Get('me') @Staff() async me(@Me() me: StaffCtx) {
    const rs = await this.em.find(Restaurant, { order: { sortOrder: 'ASC' } });
    return { id: me.id, name: me.name, email: me.email, role: me.role, global: me.global, mustChangePassword: me.mustChangePassword, permissions: ROLE_PERMISSIONS[me.role],
      restaurants: rs.filter((r) => me.global || me.restaurantIds.includes(r.id)).map((r) => ({ id: r.id, name: r.name.fr, code: r.code, slug: r.slug, status: r.status, timezone: r.timezone, requirePickupCode: r.settings.requirePickupCode, requireDeliveryCode: r.settings.requireDeliveryCode })) };
  }
  @Post('me/password') @HttpCode(200) @Staff() @Throttle({ default: { limit: 10, ttl: 60_000 } }) async password(@Me() me: StaffCtx, @Body() d: PwdDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const u = await this.em.createQueryBuilder(StaffUser, 'u').addSelect('u.passwordHash').where({ id: me.id }).getOneOrFail();
    if (!(await argon2.verify(u.passwordHash, d.current))) throw bad('BAD_CREDENTIALS', 'Mot de passe actuel incorrect.');
    if (d.current === d.password) throw bad('SAME_PASSWORD', 'Choisissez un mot de passe différent.');
    await this.em.update(StaffUser, me.id, { passwordHash: await argon2.hash(d.password), mustChangePassword: false });
    await revokeSessions(this.em, 'STAFF', me.id); await openSession(this.em, res, req, 'STAFF', me.id);
    await audit(this.em, me.actor, 'staff.password', 'staff', me.id, null);
    return { ok: true };
  }
  @Sse('stream') @SkipThrottle() @Staff('orders.read', 'orders.prepare', 'orders.deliver', 'reservations.manage', 'support.manage') stream(@Me() me: StaffCtx): Observable<MessageEvent> {
    const sees = (e: OpsEvent) => (me.global || (!!e.restaurantId && me.restaurantIds.includes(e.restaurantId))) && (e.kind === 'ticket' ? me.can('support.manage') : e.kind === 'reservation' ? me.can('reservations.manage') : me.can('orders.read') || me.can('orders.prepare') || me.can('orders.deliver'));
    return merge(this.bus.events.pipe(filter(sees), map((e) => ({ type: 'ops', data: e }))), interval(25_000).pipe(map(() => ({ type: 'ping', data: '' }))));
  }

  // ——— Commandes ———
  private filterOrders(qb: SelectQueryBuilder<Order>, me: StaffCtx, q: OrdersQuery) {
    const scope = me.scope(q.restaurantId);
    if (scope) qb.andWhere('o."restaurantId" = ANY(:scope)', { scope });
    if (q.status) { const st = q.status.split(',').filter((s) => s in S); qb.andWhere('o.status::text = ANY(:st)', { st }); }
    if (q.fulfillment) qb.andWhere('o.fulfillment = :f', { f: q.fulfillment });
    if (q.paymentMethod) qb.andWhere('o."paymentMethod" = :pm', { pm: q.paymentMethod });
    if (q.channel) qb.andWhere('o.channel = :ch', { ch: q.channel });
    if (q.from) qb.andWhere(`o."createdAt" >= (:from::date)::timestamp AT TIME ZONE r.timezone`, { from: q.from });
    if (q.to) qb.andWhere(`o."createdAt" < (:to::date + 1)::timestamp AT TIME ZONE r.timezone`, { to: q.to });
    if (q.q) qb.andWhere('(o.number ILIKE :q OR o."contactName" ILIKE :q OR o."contactPhone" ILIKE :q)', { q: `%${q.q}%` });
    // Un livreur ne voit que les livraisons qui lui sont affectées ou libres et prêtes ; un préparateur, la cuisine.
    if (me.role === Role.COURIER) qb.andWhere(`o.fulfillment='DELIVERY' AND (o."courierId" = :me OR (o."courierId" IS NULL AND o.status='PREPARING' AND o."readyAt" IS NOT NULL))`, { me: me.id });
    if (me.role === Role.PREPARER) qb.andWhere(`o.status IN ('ACCEPTED','PREPARING','READY_FOR_PICKUP')`);
    return qb;
  }
  private orderView(o: Order, me: StaffCtx) {
    const { trackingToken, idempotencyKey, requestHash, handoverCode, restaurant, ...rest } = o;
    const base = { ...rest, restaurant: restaurant && { id: restaurant.id, name: restaurant.name.fr, timezone: restaurant.timezone } };
    if (me.role !== Role.PREPARER) return base;
    return { ...base, contactPhone: null, contactEmail: null, address: null }; // minimisation
  }
  @Get('orders') @Staff('orders.read', 'orders.prepare', 'orders.deliver') async list(@Me() me: StaffCtx, @Query() q: OrdersQuery) {
    const qb = this.filterOrders(this.em.createQueryBuilder(Order, 'o').leftJoinAndSelect('o.restaurant', 'r').leftJoinAndSelect('o.items', 'i').where('true'), me, q);
    const [items, n] = await qb.orderBy('o.createdAt', 'DESC').take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount();
    return paged([items.map((o) => this.orderView(o, me)), n], q);
  }
  @Get('orders/export') @Staff('orders.read') async exportOrders(@Me() me: StaffCtx, @Query() q: ExportQuery, @Res() res: Response) {
    const rows = await this.filterOrders(this.em.createQueryBuilder(Order, 'o').leftJoinAndSelect('o.restaurant', 'r').where('true'), me, q).orderBy('o.createdAt', 'DESC').take(20000).getMany();
    await audit(this.em, me.actor, 'export.orders', 'export', null, q.restaurantId ?? null, null, { rows: rows.length });
    await sendExport(res, 'commandes', q.format, ['Numéro', 'Restaurant', 'Date', 'Mode', 'Statut', 'Paiement', 'Statut paiement', 'Client', 'Téléphone', 'Sous-total', 'Remise', 'Livraison', 'Total (DT)'],
      rows.map((o) => [o.number, o.restaurant!.name.fr, DateTime.fromJSDate(o.createdAt, { zone: o.restaurant!.timezone }).toFormat('yyyy-MM-dd HH:mm'), o.fulfillment, o.status, o.paymentMethod, o.paymentStatus, o.contactName, o.contactPhone, o.subtotal / 1000, o.discount / 1000, o.deliveryFee / 1000, o.total / 1000]));
  }
  @Get('orders/:id') @Staff('orders.read', 'orders.prepare', 'orders.deliver') async one(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    const o = await this.em.findOne(Order, { where: { id }, relations: { items: true, events: true, restaurant: true } });
    if (!o) throw notFound('Commande');
    this.checkOrder(me, o);
    o.events!.sort((a, b) => +a.createdAt - +b.createdAt);
    return this.orderView(o, me);
  }
  private checkOrder(me: StaffCtx, o: Order) {
    me.assert(o.restaurantId);
    if (me.role === Role.COURIER && (o.fulfillment !== Fulfillment.DELIVERY || (o.courierId && o.courierId !== me.id))) throw forbidden('Cette livraison ne vous est pas affectée.');
  }
  @Patch('orders/:id/status') @Staff('orders.manage', 'orders.prepare', 'orders.deliver') async status(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: StatusDto) {
    const need: Partial<Record<S, Permission>> = { ACCEPTED: 'orders.manage', REJECTED: 'orders.manage', CANCELLED: 'orders.manage', PREPARING: 'orders.prepare', READY_FOR_PICKUP: 'orders.prepare', OUT_FOR_DELIVERY: 'orders.deliver', COMPLETED: 'orders.deliver' };
    const p = need[d.status];
    if (!p || !me.can(p)) throw forbidden('Votre rôle ne permet pas cette action.');
    if (d.status === S.CANCELLED && !d.reason) throw bad('REASON_REQUIRED', 'Un motif d’annulation est obligatoire.');
    const o = await this.orders.transition(id, d.status, { actor: me.actor, reason: d.reason, code: d.code, check: (o) => {
      this.checkOrder(me, o);
      if (me.role === Role.COURIER && d.status === S.OUT_FOR_DELIVERY) { if (!o.readyAt) throw conflict('NOT_READY', 'La commande n’est pas encore prête.'); o.courierId = me.id; }
    } });
    return this.orderView(o, me);
  }
  @Post('orders/:id/ready') @HttpCode(200) @Staff('orders.prepare') async ready(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) { return this.orderView(await this.orders.markReady(id, me.actor, (o) => me.assert(o.restaurantId)), me); }
  @Patch('orders/:id/courier') @Staff('orders.manage') async courier(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: CourierDto) {
    const o = await this.em.findOneBy(Order, { id }); if (!o) throw notFound('Commande');
    me.assert(o.restaurantId);
    if (d.courierId) { const u = await this.em.findOneBy(StaffUser, { id: d.courierId, role: Role.COURIER, active: true }); if (!u?.restaurantIds.includes(o.restaurantId)) throw bad('BAD_COURIER', 'Livreur non rattaché à ce restaurant.'); }
    await this.em.update(Order, id, { courierId: d.courierId ?? null });
    await audit(this.em, me.actor, 'order.courier', 'order', id, o.restaurantId, { courierId: o.courierId }, { courierId: d.courierId });
    return { ok: true };
  }
  @Get('couriers') @Staff('orders.manage') async couriers(@Me() me: StaffCtx, @Query('restaurantId', ParseUUIDPipe) id: string) {
    me.assert(id);
    return (await this.em.findBy(StaffUser, { role: Role.COURIER, active: true })).filter((u) => u.restaurantIds.includes(id)).map(({ id, name }) => ({ id, name }));
  }

  // ——— Réservations ———
  private filterRes(me: StaffCtx, q: OrdersQuery) {
    const qb = this.em.createQueryBuilder(Reservation, 'x').leftJoinAndSelect('x.restaurant', 'r').where('true'), scope = me.scope(q.restaurantId);
    if (scope) qb.andWhere('x."restaurantId" = ANY(:scope)', { scope });
    if (q.status) qb.andWhere('x.status::text = ANY(:st)', { st: q.status.split(',').filter((s) => s in R) });
    if (q.from) qb.andWhere(`x."startsAt" >= (:from::date)::timestamp AT TIME ZONE r.timezone`, { from: q.from });
    if (q.to) qb.andWhere(`x."startsAt" < (:to::date + 1)::timestamp AT TIME ZONE r.timezone`, { to: q.to });
    if (q.q) qb.andWhere('(x.number ILIKE :q OR x."contactName" ILIKE :q OR x."contactPhone" ILIKE :q)', { q: `%${q.q}%` });
    return qb.orderBy('x.startsAt', 'ASC');
  }
  private resView(x: Reservation) { const { trackingToken, restaurant, ...rest } = x; return { ...rest, restaurant: restaurant && { id: restaurant.id, name: restaurant.name.fr, timezone: restaurant.timezone, capacity: restaurant.settings.resCapacity } }; }
  @Get('reservations') @Staff('reservations.manage') async resList(@Me() me: StaffCtx, @Query() q: OrdersQuery) {
    const [items, n] = await this.filterRes(me, q).take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount();
    return paged([items.map((x) => this.resView(x)), n], q);
  }
  @Get('reservations/export') @Staff('reservations.manage') async exportRes(@Me() me: StaffCtx, @Query() q: ExportQuery, @Res() res: Response) {
    const rows = await this.filterRes(me, q).take(20000).getMany();
    await audit(this.em, me.actor, 'export.reservations', 'export', null, q.restaurantId ?? null, null, { rows: rows.length });
    await sendExport(res, 'reservations', q.format, ['Numéro', 'Restaurant', 'Date', 'Couverts', 'Statut', 'Client', 'Téléphone', 'Email', 'Commentaire'],
      rows.map((x) => [x.number, x.restaurant!.name.fr, DateTime.fromJSDate(x.startsAt, { zone: x.restaurant!.timezone }).toFormat('yyyy-MM-dd HH:mm'), x.partySize, x.status, x.contactName, x.contactPhone, x.contactEmail, x.comment]));
  }
  @Get('reservations/:id') @Staff('reservations.manage') async resOne(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    const x = await this.em.findOne(Reservation, { where: { id }, relations: { events: true, restaurant: true } });
    if (!x) throw notFound('Réservation');
    me.assert(x.restaurantId); x.events!.sort((a, b) => +a.createdAt - +b.createdAt);
    return this.resView(x);
  }
  @Patch('reservations/:id/status') @Staff('reservations.manage') async resStatus(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: ResStatusDto) {
    if (d.status === R.CANCELLED_BY_CUSTOMER) throw forbidden('Réservé au client.');
    return this.resView(await this.reservations.transition(id, d.status, { actor: me.actor, reason: d.reason, message: d.message, check: (x) => me.assert(x.restaurantId) }));
  }
  @Patch('reservations/:id') @Staff('reservations.manage') async resEdit(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: ResEditDto) {
    return this.resView(await this.reservations.modify(id, d, me.actor, (x) => me.assert(x.restaurantId)));
  }

  // ——— Paiements ———
  private filterPay(me: StaffCtx, q: OrdersQuery) {
    const qb = this.em.createQueryBuilder(Payment, 'p').innerJoinAndSelect('p.order', 'o').innerJoinAndSelect('o.restaurant', 'r').where('true'), scope = me.scope(q.restaurantId);
    if (scope) qb.andWhere('o."restaurantId" = ANY(:scope)', { scope });
    if (q.status) qb.andWhere('p.status::text = ANY(:st)', { st: q.status.split(',').filter((s) => s in PaymentStatus) });
    if (q.from) qb.andWhere(`p."createdAt" >= (:from::date)::timestamp AT TIME ZONE r.timezone`, { from: q.from });
    if (q.to) qb.andWhere(`p."createdAt" < (:to::date + 1)::timestamp AT TIME ZONE r.timezone`, { to: q.to });
    if (q.q) qb.andWhere('(o.number ILIKE :q OR p."externalRef" ILIKE :q)', { q: `%${q.q}%` });
    return qb.orderBy('p.createdAt', 'DESC');
  }
  private payView(p: Payment) { const { order: o, redirectUrl, ...rest } = p; return { ...rest, order: { id: o!.id, number: o!.number, restaurant: o!.restaurant!.name.fr, contactName: o!.contactName, status: o!.status } }; }
  @Get('payments') @Staff('payments.read') async payments(@Me() me: StaffCtx, @Query() q: OrdersQuery) {
    const [items, n] = await this.filterPay(me, q).take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount();
    const refunds = items.length ? await this.em.createQueryBuilder(Refund, 'f').where('f."paymentId" IN (:...ids)', { ids: items.map((p) => p.id) }).getMany() : [];
    return paged([items.map((p) => ({ ...this.payView(p), refunds: refunds.filter((f) => f.paymentId === p.id) })), n], q);
  }
  @Get('payments/export') @Staff('payments.read') async exportPay(@Me() me: StaffCtx, @Query() q: ExportQuery, @Res() res: Response) {
    const rows = await this.filterPay(me, q).take(20000).getMany();
    await audit(this.em, me.actor, 'export.payments', 'export', null, q.restaurantId ?? null, null, { rows: rows.length });
    await sendExport(res, 'paiements', q.format, ['Commande', 'Restaurant', 'Date', 'Prestataire', 'Référence', 'Montant (DT)', 'Remboursé (DT)', 'Statut'],
      rows.map((p) => [p.order!.number, p.order!.restaurant!.name.fr, p.createdAt.toISOString(), p.provider, p.externalRef, p.amount / 1000, p.refundedAmount / 1000, p.status]));
  }
  @Post('payments/:id/refund') @HttpCode(200) @Staff('payments.refund') async refund(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: RefundDto) {
    const p = await this.em.findOne(Payment, { where: { id }, relations: { order: true } }); if (!p) throw notFound('Paiement');
    me.assert(p.order!.restaurantId);
    const out = await this.orders.refund(id, { ...d, actor: me.actor });
    await audit(this.em, me.actor, 'payment.refund', 'payment', id, p.order!.restaurantId, { status: p.status, refunded: p.refundedAmount }, { status: out.status, refunded: out.refundedAmount, reason: d.reason });
    return { status: out.status, refundedAmount: out.refundedAmount };
  }
}

/** Hors préfixe protégé : seule porte d'entrée du personnel. */
@ApiTags('Back-office – connexion')
@Controller('api/v1/staff')
export class StaffAuthController {
  constructor(private db: DataSource) {}
  @Post('login') @HttpCode(200) @Throttle({ default: { limit: 10, ttl: 60_000 } }) async login(@Body() d: LoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const email = d.email.trim().toLowerCase(), em = this.db.manager;
    const u = await em.createQueryBuilder(StaffUser, 'u').addSelect('u.passwordHash').where('u.email = :email AND u.active', { email }).getOne();
    const ok = await argon2.verify(u?.passwordHash ?? (await DUMMY), d.password);
    await audit(em, u ? `${u.name} <${u.email}>` : 'inconnu', u && ok ? 'staff.login' : 'staff.login_failed', 'staff', u?.id ?? null, null);
    if (!u || !ok) throw new AppError(401, 'BAD_CREDENTIALS', 'Identifiants incorrects.');
    await openSession(em, res, req, 'STAFF', u.id);
    return { ok: true, mustChangePassword: u.mustChangePassword };
  }
  @Post('logout') @HttpCode(200) async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) { await closeSession(this.db.manager, req, res, STAFF_COOKIE); return { ok: true }; }
}
