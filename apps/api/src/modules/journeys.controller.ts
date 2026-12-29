import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { timingSafeEqual } from 'node:crypto';
import { DataSource } from 'typeorm';
import { Me, sha, Staff, StaffCtx } from '../common/auth';
import { bad, conflict, notFound } from '../common/errors';
import { audit } from '../common/events';
import { Customer, Journey, JourneyRun, JourneyStep, Notification, Trigger, TRIGGERS } from '../entities';
import { checkSteps, render, stopUrl } from './journeys';

@ApiTags('Parcours clients')
@Controller('api/v1/journeys')
export class JourneysController {
  constructor(private db: DataSource) {}
  /** Lien de bas d'email et bouton « Se désabonner » des messageries. */
  @Post('unsubscribe') @HttpCode(200) @Throttle({ default: { limit: 20, ttl: 60_000 } }) async stop(@Query('id', ParseUUIDPipe) id: string, @Query('token') token?: string) {
    const r = await this.db.manager.findOneBy(JourneyRun, { id });
    if (!r || typeof token !== 'string' || !timingSafeEqual(Buffer.from(sha(r.token)), Buffer.from(sha(token)))) throw notFound('Lien');
    await this.db.manager.update(Customer, r.customerId, { marketingEmail: false, consentAt: new Date() });
    await audit(this.db.manager, 'client', 'customer.unsubscribe', 'customer', r.customerId, null);
    return { ok: true };
  }
}
class JourneyDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string; @IsIn([...TRIGGERS]) trigger: Trigger;
  @ValidateIf((_, v) => v != null) @IsInt({ message: 'Indiquez le nombre de jours sans commande.' }) @Min(1) @Max(730) inactiveDays?: number | null;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsUUID(undefined, { each: true }) restaurantIds?: string[]; @IsArray() steps: JourneyStep[]; @IsOptional() @IsBoolean() exitOnOrder?: boolean;
}
class ActiveDto { @IsBoolean() active: boolean }

@ApiTags('Back-office – parcours clients')
@Controller('api/v1/admin/journeys')
export class JourneysAdminController {
  constructor(private db: DataSource) {}
  private get em() { return this.db.manager; }
  private async load(id: string) { const j = await this.em.findOneBy(Journey, { id }); if (!j) throw notFound('Parcours'); return j; }
  @Get() @Staff('promotions.manage') async list() {
    const [items, stats, logs, [audience]] = await Promise.all([
      this.em.find(Journey, { order: { createdAt: 'ASC' } }),
      // Commandes passées dans les 30 jours suivant l'entrée : une corrélation, pas une preuve que le parcours en est la cause.
      this.db.query(`SELECT r."journeyId" id, count(*)::int entered, count(*) FILTER (WHERE r.status='RUNNING')::int running, count(o.n)::int ordered, (COALESCE(sum(o.total),0)*1000)::bigint sales FROM journey_runs r LEFT JOIN LATERAL (SELECT count(*) n, sum(o.total) total FROM orders o WHERE o."customerId"=r."customerId" AND o.status='COMPLETED' AND o."createdAt">r."createdAt" AND o."createdAt"<r."createdAt"+interval '30 days' HAVING count(*)>0) o ON true GROUP BY 1`),
      this.db.query(`SELECT "journeyId" id, "stepId" step, result, count(*)::int n FROM journey_logs GROUP BY 1,2,3`),
      this.db.query(`SELECT count(*)::int total, count(*) FILTER (WHERE "marketingEmail" AND "emailVerified")::int email, count(*) FILTER (WHERE "marketingSms" AND "phoneVerified")::int sms FROM customers WHERE status='ACTIVE'`),
    ]);
    return { audience, items: items.map((j) => { const s = stats.find((x: any) => x.id === j.id); return { ...j, stats: { entered: s?.entered ?? 0, running: s?.running ?? 0, ordered: s?.ordered ?? 0, sales: Number(s?.sales ?? 0) }, logs: logs.filter((x: any) => x.id === j.id).map(({ step, result, n }: any) => ({ step, result, n })) }; }) };
  }
  private async clean(d: JourneyDto) {
    if (d.trigger === 'customer.inactive' && !d.inactiveDays) throw bad('BAD_DAYS', 'Indiquez le nombre de jours sans commande.');
    return { name: d.name.trim(), trigger: d.trigger, inactiveDays: d.trigger === 'customer.inactive' ? d.inactiveDays! : null, restaurantIds: d.restaurantIds ?? [], exitOnOrder: !!d.exitOnOrder, steps: await checkSteps(this.em, d.steps) };
  }
  @Post() @Staff('promotions.manage') async add(@Me() me: StaffCtx, @Body() d: JourneyDto) { const j = await this.em.save(Journey, this.em.create(Journey, await this.clean(d))); await audit(this.em, me.actor, 'journey.create', 'journey', j.id, null, null, d); return j; }
  @Put(':id') @Staff('promotions.manage') async edit(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() d: JourneyDto) {
    const j = await this.load(id), v = await this.clean(d); if (j.active && !v.steps.length) throw bad('EMPTY', 'Un parcours actif doit garder au moins une étape.');
    if (j.active && (v.trigger !== j.trigger || v.inactiveDays !== j.inactiveDays)) throw conflict('ACTIVE', 'Mettez le parcours en pause avant de changer son déclencheur.');
    await audit(this.em, me.actor, 'journey.update', 'journey', id, null, j, v); return this.em.save(Journey, Object.assign(j, v));
  }
  @Patch(':id/active') @Staff('promotions.manage') async activate(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string, @Body() { active }: ActiveDto) {
    const j = await this.load(id); if (active && !j.steps.length) throw bad('EMPTY', 'Ajoutez au moins une étape avant d’activer.');
    if (active !== j.active) { j.active = active; if (active) j.activatedAt = new Date(); await this.em.save(Journey, j); await audit(this.em, me.actor, active ? 'journey.start' : 'journey.pause', 'journey', id, null); }
    return j;
  }
  @Delete(':id') @Staff('promotions.manage') async remove(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) { const j = await this.load(id); if (j.active) throw conflict('ACTIVE', 'Mettez le parcours en pause avant de le supprimer.'); await this.em.delete(Journey, id); await audit(this.em, me.actor, 'journey.delete', 'journey', id, null, j); return { ok: true }; }
  /** Envoie tous les emails du parcours à la personne connectée, en français et en arabe s'il existe. */
  @Post(':id/test') @HttpCode(200) @Staff('promotions.manage') @Throttle({ default: { limit: 5, ttl: 60_000 } }) async test(@Me() me: StaffCtx, @Param('id', ParseUUIDPipe) id: string) {
    const all = (xs: JourneyStep[]): JourneyStep[] => xs.flatMap((s) => [s, ...all(s.yes ?? []), ...all(s.no ?? [])]), mails = all((await this.load(id)).steps).filter((s) => s.type === 'email'); let n = 0;
    for (const s of mails) for (const locale of s.text?.ar ? ['fr', 'ar'] : ['fr']) { const r = render(s, { firstName: me.name.split(' ')[0], locale }, 'CIAO CIAO', stopUrl(locale)); await this.em.insert(Notification, { channel: 'EMAIL', recipient: me.email, template: 'journey', entity: 'journey-test', ...r, subject: `[Essai] ${r.subject}` }); n++; }
    return { sent: n, to: me.email };
  }
}
