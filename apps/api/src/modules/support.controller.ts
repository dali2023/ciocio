import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { ArrayMaxSize, Equals, IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from 'class-validator';
import { timingSafeEqual } from 'node:crypto';
import { DateTime } from 'luxon';
import { DataSource, EntityManager, In } from 'typeorm';
import { Cust, CustomerOnly, Me, sha, Staff, StaffCtx } from '../common/auth';
import { I18nDto, NormEmail, NormPhone, PageQuery, paged, PHONE } from '../common/dto';
import { bad, conflict, forbidden, notFound } from '../common/errors';
import { audit, lock, notifyOps } from '../common/events';
import { ContentPage, Customer, Order, PRIORITIES, Priority, Reservation, SiteSetting, StaffUser, Ticket, TICKET_CATEGORIES, TICKET_STATUSES, TicketMessage, TicketStatus } from '../entities';
import { notify } from './notify';
import { commonWords, dueAt, handles, openTicket, suggestPriority, supportSettings, tellClient, tellStaff } from './support';

const CATS = [...TICKET_CATEGORIES], LIVE = `p.published AND (p."publishAt" IS NULL OR p."publishAt"<=now()) AND (p."unpublishAt" IS NULL OR p."unpublishAt">now())`;
const WRITE = { default: { limit: 20, ttl: 60_000 } };
const SUBJECT: Record<string, string> = { general: 'Question générale', commande: 'Commande', reservation: 'Réservation', formation: 'Formation', franchise: 'Franchise', recrutement: 'Recrutement' };
class MessageDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) name: string;
  @ApiProperty() @NormEmail() @IsEmail() email: string;
  @ApiPropertyOptional() @NormPhone() @IsOptional() @Matches(PHONE) phone?: string;
  @ApiProperty({ enum: CATS }) @IsIn(CATS) category: string;
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(4000) message: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['fr', 'ar']) locale?: string;
  @ApiPropertyOptional({ description: 'Formation demandée' }) @IsOptional() @IsUUID() courseId?: string;
  @ApiPropertyOptional({ description: 'Commande concernée' }) @IsOptional() @IsUUID() orderId?: string;
  @ApiPropertyOptional({ description: 'Réservation concernée' }) @IsOptional() @IsUUID() reservationId?: string;
  @ApiPropertyOptional({ description: 'Jeton de suivi de la commande ou de la réservation' }) @IsOptional() @IsString() @MaxLength(100) token?: string;
  /** Piège à robots : doit rester vide. */
  @IsOptional() @Equals('') website?: string;
}
class ReplyDto { @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) token?: string; @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(4000) message: string }
class RatingDto { @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) token?: string; @ApiProperty() @IsInt() @Min(1) @Max(5) rating: number; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) comment?: string }

const same = (a: string, b?: string) => !!b && timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

@ApiTags('Service client')
@Controller('api/v1')
export class SupportController {
  constructor(private db: DataSource) {}
  private get em() { return this.db.manager; }

  @Post('contact') @Throttle({ default: { limit: 5, ttl: 60_000 } }) async contact(@Body() { website, courseId, orderId, reservationId, token, message, ...d }: MessageDto, @Cust() c: Customer | null) {
    let body = message, subject = SUBJECT[d.category], restaurantId: string | null = null, phone = d.phone ?? null;
    if (courseId) {
      const p = await this.em.createQueryBuilder(ContentPage, 'p').where(`p.id = :id AND type='COURSE' AND ${LIVE}`, { id: courseId }).getOne(), at = p?.details?.startsAt;
      if (!p || p.details?.full || (at && new Date(at) < new Date())) throw conflict('COURSE_CLOSED', 'Les inscriptions à cette formation sont closes.');
      if (!d.phone) throw bad('PHONE_REQUIRED', 'Indiquez un téléphone pour que nous puissions confirmer votre place.');
      d.category = 'formation'; subject = `Formation : ${p.title.fr}`;
      body = `Demande d’inscription : ${p.title.fr}${at ? `, ${DateTime.fromISO(at).setZone('Africa/Tunis').toFormat('dd/MM/yyyy HH:mm')}` : ''}\n\n${message}`;
    }
    const linked = orderId ? await this.em.findOneBy(Order, { id: orderId }) : reservationId ? await this.em.findOneBy(Reservation, { id: reservationId }) : null;
    if (orderId || reservationId) {
      if (!linked || !((c && linked.customerId === c.id) || same(linked.trackingToken, token))) throw notFound('Élément');
      d.category = orderId ? 'commande' : 'reservation'; subject = `${SUBJECT[d.category]} ${linked.number}`; restaurantId = linked.restaurantId; phone ??= linked.contactPhone;
    }
    const s = (await this.em.findOneBy(SiteSetting, { key: 'site' }))?.value as any;
    const t = await this.db.transaction(async (em) => {
      const t = await openTicket(em, { ...d, phone, subject, restaurantId, locale: d.locale ?? 'fr', customerId: c?.id ?? null, orderId: orderId ?? null, reservationId: reservationId ?? null }, { author: 'CLIENT', body });
      const to = s?.contactRouting?.[d.category] || s?.contactRouting?.general || s?.email;
      if (to) await notify(em, { email: to }, 'contact', { name: d.name, email: d.email, phone: phone ?? '', category: `${t.number}, ${subject}`, message: body }, 'contact', t.id);
      await tellClient(em, t, 'ticket.received');
      return t;
    });
    return { ok: true, id: t.id, number: t.number, token: t.token };
  }
  private async own(em: EntityManager, id: string, c: Customer | null, token?: string) {
    const t = await em.findOneBy(Ticket, { id });
    if (!t || !((c && t.customerId === c.id) || same(t.token, token))) throw notFound('Demande');
    return t;
  }
  private async view(t: Ticket) {
    const ms = await this.em.find(TicketMessage, { where: { ticketId: t.id, internal: false }, order: { createdAt: 'ASC' } }), { id, number, subject, category, status, createdAt, rating, ratingComment } = t;
    return { id, number, subject, category, status, createdAt, rating, ratingComment, messages: ms.map((m) => ({ id: m.id, author: m.author, name: m.author === 'CLIENT' ? m.name : 'CIAO CIAO', body: m.body, createdAt: m.createdAt })) };
  }
  @Get('tickets/:id') async get(@Param('id', ParseUUIDPipe) id: string, @Cust() c: Customer | null, @Query('token') token?: string) { return this.view(await this.own(this.em, id, c, token)); }
  @Post('tickets/:id/messages') @HttpCode(200) @Throttle(WRITE) async reply(@Param('id', ParseUUIDPipe) id: string, @Body() d: ReplyDto, @Cust() c: Customer | null) {
    return this.view(await this.db.transaction(async (em) => {
      await lock(em, `ticket:${id}`); const t = await this.own(em, id, c, d.token), again = t.status === 'WAITING' || t.status === 'RESOLVED';
      if (await em.countBy(TicketMessage, { ticketId: id }) >= 200) throw conflict('TOO_MANY', 'Cette demande contient trop de messages. Ouvrez-en une nouvelle.');
      await em.save(TicketMessage, em.create(TicketMessage, { ticketId: id, author: 'CLIENT', name: t.name, body: d.message }));
      await em.update(Ticket, id, { status: t.status === 'NEW' ? 'NEW' : 'OPEN', resolvedAt: null });
      // Un seul email par relance : inutile d'en envoyer un à chaque phrase ajoutée.
      if (again) await tellStaff(em, t, 'staff.ticket');
      await notifyOps(em, { kind: 'ticket', action: 'reply', restaurantId: t.restaurantId, id, number: t.number, status: 'OPEN' });
      return em.findOneByOrFail(Ticket, { id });
    }));
  }
  @Post('tickets/:id/rating') @HttpCode(200) @Throttle(WRITE) async rate(@Param('id', ParseUUIDPipe) id: string, @Body() d: RatingDto, @Cust() c: Customer | null) {
    const t = await this.own(this.em, id, c, d.token); if (t.status !== 'RESOLVED') throw conflict('NOT_RESOLVED', 'Vous pourrez donner votre avis quand la demande sera traitée.');
    await this.em.update(Ticket, id, { rating: d.rating, ratingComment: d.comment?.trim() || null });
    return this.view(await this.em.findOneByOrFail(Ticket, { id }));
  }
  @Get('customers/me/tickets') @CustomerOnly() async mine(@Cust() c: Customer, @Query() q: PageQuery) {
    // Une tâche interne liée au client reste invisible tant qu'on ne lui a pas écrit.
    const qb = this.em.createQueryBuilder(Ticket, 't').where(`t."customerId"=:id AND EXISTS (SELECT 1 FROM ticket_messages m WHERE m."ticketId"=t.id AND NOT m.internal)`, { id: c.id });
    const [i, n] = await qb.orderBy('t.updatedAt', 'DESC').take(q.limit).skip((q.page - 1) * q.limit).getManyAndCount();
    return paged([i.map(({ id, number, subject, category, status, createdAt, updatedAt }) => ({ id, number, subject, category, status, createdAt, updatedAt })), n], q);
  }
}

class TicketsQuery extends PageQuery {
  @IsOptional() @IsIn(['open', 'all', ...TICKET_STATUSES]) status?: string; @IsOptional() @IsIn([...PRIORITIES]) priority?: Priority; @IsOptional() @IsIn(CATS) category?: string;
  @IsOptional() @IsIn(['mine', 'none', 'late']) view?: string;
}
class NewTicketDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string; @NormEmail() @IsOptional() @IsEmail() email?: string; @NormPhone() @IsOptional() @Matches(PHONE, { message: 'Téléphone invalide.' }) phone?: string;
  @IsIn(CATS) category: string; @IsOptional() @IsString() @MaxLength(200) subject?: string; @IsString() @Matches(/\S/) @MaxLength(4000) message: string;
  @IsOptional() @IsIn([...PRIORITIES]) priority?: Priority; @ValidateIf((_, v) => v != null) @IsUUID() restaurantId?: string | null; @IsOptional() @IsString() @MaxLength(40) orderNumber?: string;
}
class PatchTicketDto {
  @IsOptional() @IsIn([...TICKET_STATUSES]) status?: TicketStatus; @IsOptional() @IsIn([...PRIORITIES]) priority?: Priority; @IsOptional() @IsIn(CATS) category?: string;
  @ValidateIf((_, v) => v != null) @IsUUID() assigneeId?: string | null; @ValidateIf((_, v) => v != null) @IsUUID() restaurantId?: string | null;
}
class StaffReplyDto { @IsString() @Matches(/\S/) @MaxLength(4000) message: string; @IsOptional() @IsBoolean() internal?: boolean; @IsOptional() @IsBoolean() resolve?: boolean }
class PresenceDto { @IsOptional() @IsBoolean() typing?: boolean }
class CannedDto { @IsString() @MinLength(1) @MaxLength(120) title: string; @ValidateNested() @Type(() => I18nDto) text: I18nDto }
class SettingsDto {
  @IsObject() hours: Record<string, number>; @IsObject() assign: Record<string, string>; @IsArray() @ArrayMaxSize(60) @ValidateNested({ each: true }) @Type(() => CannedDto) canned: CannedDto[];
  @IsObject() words: { URGENT: string[]; HIGH: string[] };
}
const OPEN = `t.status<>'RESOLVED'`, LATE = `(t."dueAt"<now() AND t."firstReplyAt" IS NULL AND ${OPEN})`;

@ApiTags('Back-office – service client')
@Controller('api/v1/admin')
export class SupportAdminController {
  constructor(private db: DataSource) {}
  private get em() { return this.db.manager; }
  private async load(me: StaffCtx, id: string, em = this.em) {
    const t = await em.findOneBy(Ticket, { id }); if (!t) throw notFound('Demande'); me.assert(t.restaurantId); return t;
  }
  @Get('tickets') @Staff('support.read', 'support.manage') async list(@Me() me: StaffCtx, @Query() q: TicketsQuery) {
    const qb = this.em.createQueryBuilder(Ticket, 't').where('true'), scope = me.scope(q.restaurantId), st = q.status ?? 'open';
    if (scope) qb.andWhere('t."restaurantId"=ANY(:scope)', { scope });
    if (st === 'open') qb.andWhere(OPEN); else if (st !== 'all') qb.andWhere('t.status=:st', { st });
    if (q.priority) qb.andWhere('t.priority=:p', { p: q.priority }); if (q.category) qb.andWhere('t.category=:c', { c: q.category });
    if (q.view === 'mine') qb.andWhere('t."assigneeId"=:me', { me: me.id }); if (q.view === 'none') qb.andWhere('t."assigneeId" IS NULL'); if (q.view === 'late') qb.andWhere(LATE);
    if (q.q) qb.andWhere('(t.number ILIKE :q OR t.name ILIKE :q OR t.email ILIKE :q OR t.phone ILIKE :q OR t.subject ILIKE :q)', { q: `%${q.q}%` });
    if (st === 'open') qb.addSelect(`array_position(ARRAY['URGENT','HIGH','NORMAL','LOW'], t.priority::text)`, 'rank').orderBy(`(t.status='WAITING')`, 'ASC').addOrderBy('rank', 'ASC').addOrderBy('t."createdAt"', 'ASC');
    else qb.orderBy('t."updatedAt"', 'DESC');
    const [i, n] = await Promise.all([qb.clone().limit(q.limit).offset((q.page - 1) * q.limit).getMany(), qb.getCount()]), staff = await this.names(i.map((t) => t.assigneeId));
    return paged([i.map(({ token, viewers, ...t }) => ({ ...t, assignee: staff[t.assigneeId ?? ''] ?? null, late: !!t.dueAt && t.dueAt < new Date() && !t.firstReplyAt && t.status !== 'RESOLVED' })), n], q);
  }
  private async names(ids: (string | null)[]) { const x = ids.filter(Boolean) as string[]; return Object.fromEntries((x.length ? await this.em.findBy(StaffUser, { id: In(x) }) : []).map((u) => [u.id, u.name])) as Record<string, string>; }

  @Get('tickets/stats') @Staff('support.read', 'support.manage') async stats(@Me() me: StaffCtx, @Query() q: PageQuery, @Query('days') d?: string) {
    const days = Math.min(365, Math.max(1, Number(d) || 30)), p = [me.scope(q.restaurantId), days], W = `($1::uuid[] IS NULL OR t."restaurantId"=ANY($1))`, P = `t."createdAt" > now()-make_interval(days => $2)`;
    const FIRST = `percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM t."firstReplyAt"-t."createdAt")/60)`, DONE = `percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM t."resolvedAt"-t."createdAt")/60)`;
    const [[now], [period], categories, agents, texts] = await Promise.all([
      this.db.query(`SELECT count(*)::int open, count(*) FILTER (WHERE t.status='NEW')::int fresh, count(*) FILTER (WHERE t."assigneeId" IS NULL)::int unassigned, count(*) FILTER (WHERE ${LATE})::int late FROM tickets t WHERE ${W} AND ${OPEN}`, [p[0]]),
      this.db.query(`SELECT count(*)::int total, count(*) FILTER (WHERE t.status='RESOLVED')::int resolved, ${FIRST} "firstReply", ${DONE} "resolution", avg(t.rating)::float rating, count(t.rating)::int ratings FROM tickets t WHERE ${W} AND ${P}`, p),
      this.db.query(`SELECT t.category, count(*)::int total, count(*) FILTER (WHERE ${OPEN})::int open, avg(t.rating)::float rating FROM tickets t WHERE ${W} AND ${P} GROUP BY 1 ORDER BY 2 DESC`, p),
      this.db.query(`SELECT u.name, count(*)::int total, count(*) FILTER (WHERE t.status='RESOLVED')::int resolved, ${FIRST} "firstReply", avg(t.rating)::float rating FROM tickets t JOIN staff_users u ON u.id=t."assigneeId" WHERE ${W} AND ${P} GROUP BY u.id ORDER BY 2 DESC`, p),
      this.db.query(`SELECT DISTINCT ON (t.id) m.body FROM tickets t JOIN ticket_messages m ON m."ticketId"=t.id AND m.author='CLIENT' WHERE ${W} AND ${P} ORDER BY t.id, m."createdAt" LIMIT 2000`, p),
    ]);
    return { days, now, period, categories, agents, words: commonWords(texts.map((x: any) => x.body)) };
  }
  private async agents(restaurantId: string | null) { return (await this.em.find(StaffUser, { where: { active: true }, order: { name: 'ASC' } })).filter((u) => handles(u, restaurantId)).map((u) => ({ id: u.id, name: u.name })); }
  @Get('tickets/settings') @Staff('support.read', 'support.manage') async settings(@Me() me: StaffCtx) { return { ...(await supportSettings(this.em)), agents: me.global ? (await this.em.findBy(StaffUser, { active: true })).filter((u) => handles(u, null)).map((u) => ({ id: u.id, name: u.name })) : [], editable: me.global && me.can('support.manage') }; }
  @Put('tickets/settings') @Staff('support.manage') async saveSettings(@Me() me: StaffCtx, @Body() d: SettingsDto) {
    if (!me.global) throw forbidden('Ces réglages valent pour toutes les boutiques.');
    const hours: Record<string, number> = {}; for (const p of PRIORITIES) { const h = d.hours?.[p]; if (h == null) continue; if (!Number.isFinite(h) || h <= 0 || h > 720) throw bad('BAD_VALUE', 'Délai attendu entre 1 et 720 heures.'); hours[p] = h; }
    const assign: Record<string, string> = {}; for (const c of CATS) { const id = d.assign?.[c]; if (!id) continue; const u = typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id) ? await this.em.findOneBy(StaffUser, { id }) : null; if (!u || !handles(u, null)) throw bad('BAD_ASSIGNEE', 'Cette personne ne traite pas les demandes de toutes les boutiques.'); assign[c] = id; }
    const list = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string' && !!x.trim() && x.length <= 60).slice(0, 80).map((x) => x.trim());
    const value = { hours, assign, canned: d.canned, words: { URGENT: list(d.words?.URGENT), HIGH: list(d.words?.HIGH) } } as any, before = (await this.em.findOneBy(SiteSetting, { key: 'support' }))?.value;
    await this.em.save(SiteSetting, { key: 'support', value }); await audit(this.em, me.actor, 'support.settings', 'setting', null, null, before, value);
    return value;
  }
  @Post('tickets') @Staff('support.manage') async create(@Me() me: StaffCtx, @Body() d: NewTicketDto) {
    if (!d.email && !d.phone) throw bad('CONTACT_REQUIRED', 'Indiquez un email ou un téléphone.');
    const o = d.orderNumber ? await this.em.findOneBy(Order, { number: d.orderNumber.trim().toUpperCase() }) : null; if (d.orderNumber && !o) throw notFound('Commande');
    const restaurantId = o?.restaurantId ?? d.restaurantId ?? null; me.assert(restaurantId);
    const c = await this.em.findOne(Customer, { where: [...(d.email ? [{ email: d.email, status: 'ACTIVE' as const, emailVerified: true }] : []), ...(d.phone ? [{ phone: d.phone, status: 'ACTIVE' as const, phoneVerified: true }] : [])] });
    return this.db.transaction(async (em) => {
      const { token, viewers, ...t } = await openTicket(em, { source: 'STAFF', status: 'OPEN', category: d.category, subject: d.subject?.trim() || (o ? `Commande ${o.number}` : SUBJECT[d.category]), name: d.name, email: d.email ?? null, phone: d.phone ?? null, priority: d.priority, restaurantId, orderId: o?.id ?? null, customerId: o?.customerId ?? c?.id ?? null, locale: c?.locale ?? 'fr', assigneeId: me.id }, { author: 'CLIENT', body: d.message });
      await audit(em, me.actor, 'ticket.create', 'ticket', t.id, restaurantId); return t;
    });
  }
  @Get('tickets/:id') @Staff('support.read', 'support.manage') async one(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    const { token, viewers, ...t } = await this.load(me, id), scope = me.scope(), s = await supportSettings(this.em);
    const messages = await this.em.find(TicketMessage, { where: { ticketId: id }, order: { createdAt: 'ASC' } });
    const who = [scope, t.customerId, t.email, t.phone], IN = `($1::uuid[] IS NULL OR x."restaurantId"=ANY($1))`, SAME = (e: string, p: string) => `(x."customerId"=$2 OR ($3::text IS NOT NULL AND lower(x."${e}")=$3) OR ($4::text IS NOT NULL AND x."${p}"=$4))`;
    const [orders, reservations, others, [sum]] = await Promise.all([
      this.db.query(`SELECT x.id, x.number, x.status, (x.total*1000)::int total, x."createdAt" FROM orders x WHERE ${IN} AND ${SAME('contactEmail', 'contactPhone')} ORDER BY x."createdAt" DESC LIMIT 5`, who),
      this.db.query(`SELECT x.id, x.number, x.status, x."startsAt", x."partySize" FROM reservations x WHERE ${IN} AND ${SAME('contactEmail', 'contactPhone')} ORDER BY x."startsAt" DESC LIMIT 5`, who),
      this.db.query(`SELECT x.id, x.number, x.subject, x.status, x."createdAt" FROM tickets x WHERE x.id<>$5 AND ${IN} AND ${SAME('email', 'phone')} ORDER BY x."createdAt" DESC LIMIT 5`, [...who, id]),
      this.db.query(`SELECT count(*)::int n, (COALESCE(sum(x.total),0)*1000)::bigint total FROM orders x WHERE x.status='COMPLETED' AND ${IN} AND ${SAME('contactEmail', 'contactPhone')}`, who),
    ]);
    const first = messages.find((m) => m.author === 'CLIENT')?.body, hint = first && t.status !== 'RESOLVED' ? suggestPriority(messages.filter((m) => m.author === 'CLIENT').map((m) => m.body).join('\n'), s.words) : null;
    return { ...t, messages, late: !!t.dueAt && t.dueAt < new Date() && !t.firstReplyAt && t.status !== 'RESOLVED', agents: await this.agents(t.restaurantId), canned: s.canned,
      hint: hint && PRIORITIES.indexOf(hint.priority) > PRIORITIES.indexOf(t.priority) ? hint : null, client: { orders, reservations, tickets: others, completed: sum.n, spent: Number(sum.total) } };
  }
  @Patch('tickets/:id') @Staff('support.manage') async patch(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: PatchTicketDto) {
    await this.db.transaction(async (em) => {
      await lock(em, `ticket:${id}`); const t = await this.load(me, id, em), next: Partial<Ticket> = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
      if (next.restaurantId !== undefined && next.restaurantId !== t.restaurantId) { me.assert(next.restaurantId); if (next.assigneeId === undefined && t.assigneeId) { const u = await em.findOneBy(StaffUser, { id: t.assigneeId }); if (!u || !handles(u, next.restaurantId ?? null)) next.assigneeId = null; } }
      if (next.assigneeId) { const u = await em.findOneBy(StaffUser, { id: next.assigneeId }); if (!u || !handles(u, next.restaurantId !== undefined ? next.restaurantId : t.restaurantId)) throw bad('BAD_ASSIGNEE', 'Cette personne ne peut pas traiter cette demande.'); }
      if (next.priority && next.priority !== t.priority) { next.dueAt = dueAt(t.createdAt, next.priority, await supportSettings(em)); next.lateNotifiedAt = null; }
      if (next.status && next.status !== t.status) next.resolvedAt = next.status === 'RESOLVED' ? new Date() : null;
      await em.update(Ticket, id, next);
      if (next.status === 'RESOLVED' && t.status !== 'RESOLVED' && t.source !== 'JOURNEY') await tellClient(em, { ...t, ...next } as Ticket, 'ticket.resolved');
      await audit(em, me.actor, 'ticket.update', 'ticket', id, t.restaurantId, Object.fromEntries(Object.keys(d).map((k) => [k, (t as any)[k]])), d);
    });
    return this.one(me, id);
  }
  @Post('tickets/:id/messages') @HttpCode(200) @Staff('support.manage') async answer(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: StaffReplyDto) {
    await this.db.transaction(async (em) => {
      await lock(em, `ticket:${id}`); const t = await this.load(me, id, em);
      await em.save(TicketMessage, em.create(TicketMessage, { ticketId: id, author: 'STAFF', name: me.name, staffId: me.id, body: d.message, internal: !!d.internal }));
      if (d.internal) { await em.update(Ticket, id, { status: t.status === 'NEW' ? 'OPEN' : t.status }); return; }
      if (!t.email && !t.phone) throw bad('CONTACT_REQUIRED', 'Ce client n’a laissé ni email ni téléphone.');
      const agent = await em.findOneByOrFail(StaffUser, { id: me.id });
      await em.update(Ticket, id, { status: d.resolve ? 'RESOLVED' : 'WAITING', resolvedAt: d.resolve ? new Date() : null, firstReplyAt: t.firstReplyAt ?? new Date(), assigneeId: t.assigneeId ?? (handles(agent, t.restaurantId) ? me.id : null) });
      await tellClient(em, t, d.resolve ? 'ticket.resolved' : 'ticket.reply', d.message);
      await notifyOps(em, { kind: 'ticket', action: 'status', restaurantId: t.restaurantId, id, number: t.number, status: d.resolve ? 'RESOLVED' : 'WAITING' });
    });
    return this.one(me, id);
  }
  /** Signale sa présence sur la fiche et renvoie les collègues qui y sont aussi. */
  @Post('tickets/:id/presence') @HttpCode(200) @Staff('support.manage') async presence(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: PresenceDto) {
    await this.load(me, id);
    const [[r]] = await this.db.query(`UPDATE tickets SET viewers=(SELECT COALESCE(jsonb_object_agg(k,v),'{}') FROM jsonb_each(viewers) e(k,v) WHERE (v->>'at')::timestamptz > now()-interval '1 minute') || jsonb_build_object($2::text, jsonb_build_object('name',$3::text,'at',now(),'typing',$4::boolean)) WHERE id=$1 RETURNING viewers`, [id, me.id, me.name, !!d.typing]);
    return Object.entries(r.viewers as Ticket['viewers']).filter(([k, v]) => k !== me.id && Date.now() - +new Date(v.at) < 40_000).map(([, v]) => ({ name: v.name, typing: v.typing }));
  }
}
