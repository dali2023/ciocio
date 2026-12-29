import { CanActivate, createParamDecorator, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response } from 'express';
import { DataSource, EntityManager } from 'typeorm';
import { config } from '../config';
import { Customer, Role, Session, StaffUser } from '../entities';
import { AppError, forbidden } from './errors';

export const PERMISSIONS = [
  'orders.read', 'orders.manage', 'orders.prepare', 'orders.deliver', 'reservations.manage', 'catalog.manage', 'catalog.local',
  'restaurants.manage', 'restaurants.settings', 'content.manage', 'promotions.manage', 'loyalty.manage', 'customers.read',
  'payments.read', 'payments.refund', 'reports.read', 'users.manage', 'audit.read', 'support.read', 'support.manage', 'targets.manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SUPER_ADMIN: PERMISSIONS,
  DIRECTION: ['orders.read', 'customers.read', 'payments.read', 'reports.read', 'audit.read', 'support.read', 'targets.manage'],
  MARKETING: ['content.manage', 'promotions.manage', 'catalog.manage', 'support.read', 'support.manage'],
  RESTAURANT_ADMIN: ['orders.read', 'orders.manage', 'orders.prepare', 'orders.deliver', 'reservations.manage', 'catalog.local',
    'restaurants.settings', 'loyalty.manage', 'customers.read', 'payments.read', 'reports.read', 'users.manage', 'support.read', 'support.manage'],
  RESERVATION_AGENT: ['reservations.manage'],
  ORDER_AGENT: ['orders.read', 'orders.manage', 'orders.prepare', 'orders.deliver'],
  PREPARER: ['orders.prepare'],
  COURIER: ['orders.deliver'],
  ACCOUNTING: ['payments.read', 'payments.refund'],
};
export const GLOBAL_ROLES: Role[] = [Role.SUPER_ADMIN, Role.DIRECTION, Role.MARKETING, Role.ACCOUNTING];

export class StaffCtx {
  id: string; name: string; email: string; role: Role; restaurantIds: string[]; mustChangePassword: boolean; sessionId: string;
  get global() { return GLOBAL_ROLES.includes(this.role); }
  get actor() { return `${this.name} <${this.email}>`; }
  can(p: Permission) { return ROLE_PERMISSIONS[this.role].includes(p); }
  assert(restaurantId: string | null | undefined) {
    if (!this.global && (!restaurantId || !this.restaurantIds.includes(restaurantId))) throw forbidden('Ce restaurant est hors de votre périmètre.');
  }
  /** Restaurants à filtrer : null = tous. */
  scope(requested?: string): string[] | null {
    if (requested) { this.assert(requested); return [requested]; }
    return this.global ? null : this.restaurantIds;
  }
}

export const STAFF_COOKIE = 'cc_staff', CUSTOMER_COOKIE = 'cc_session';
export const sha = (v: string) => createHash('sha256').update(v).digest('hex');
const DURATION = { STAFF: 12 * 3600_000, CUSTOMER: 30 * 86400_000 };

export async function openSession(em: EntityManager, res: Response, req: Request, type: 'STAFF' | 'CUSTOMER', subjectId: string) {
  const token = randomBytes(32).toString('base64url');
  await em.insert(Session, { tokenHash: sha(token), subjectType: type, subjectId, expiresAt: new Date(Date.now() + DURATION[type]), userAgent: req.headers['user-agent']?.slice(0, 250) ?? null });
  res.cookie(type === 'STAFF' ? STAFF_COOKIE : CUSTOMER_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/', maxAge: DURATION[type] });
}
export async function revokeSessions(em: EntityManager, type: 'STAFF' | 'CUSTOMER', subjectId: string) {
  await em.createQueryBuilder().update(Session).set({ revokedAt: new Date() }).where('"subjectType" = :type AND "subjectId" = :subjectId AND "revokedAt" IS NULL', { type, subjectId }).execute();
}
export async function closeSession(em: EntityManager, req: Request, res: Response, cookie: string) {
  const token = req.cookies?.[cookie];
  if (token) await em.update(Session, { tokenHash: sha(token) }, { revokedAt: new Date() });
  res.clearCookie(cookie, { path: '/' });
}
async function findSession(db: DataSource, token: string | undefined, type: string) {
  if (!token || typeof token !== 'string') return null;
  const s = await db.manager.findOneBy(Session, { tokenHash: sha(token), subjectType: type as any });
  return s && !s.revokedAt && s.expiresAt > new Date() ? s : null;
}

type Access = { kind: 'staff'; perms: Permission[] } | { kind: 'customer' };
const ACCESS = 'access';
/** Utilisateur interne ayant au moins une des permissions listées (aucune = simple connexion). */
export const Staff = (...perms: Permission[]) => SetMetadata(ACCESS, { kind: 'staff', perms } satisfies Access);
export const CustomerOnly = () => SetMetadata(ACCESS, { kind: 'customer' } satisfies Access);

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(private reflector: Reflector, private db: DataSource) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    // CSRF : en complément de SameSite=Lax, toute écriture portant un cookie doit venir de notre origine.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.headers.origin && (req.cookies?.[STAFF_COOKIE] || req.cookies?.[CUSTOMER_COOKIE])
      && req.headers.origin !== new URL(config.publicUrl).origin) throw forbidden('Origine de la requête refusée.');
    const access = this.reflector.getAllAndOverride<Access>(ACCESS, [ctx.getHandler(), ctx.getClass()]);
    const isAdmin = req.path.startsWith('/api/v1/admin');
    if (isAdmin && !access) throw forbidden(); // sécurité par défaut
    if (access?.kind === 'staff') {
      const s = await findSession(this.db, req.cookies?.[STAFF_COOKIE], 'STAFF');
      const u = s && (await this.db.manager.findOneBy(StaffUser, { id: s.subjectId, active: true }));
      if (!u) throw new AppError(401, 'UNAUTHENTICATED', 'Connexion requise.');
      const staff: StaffCtx = Object.assign(new StaffCtx(), { id: u.id, name: u.name, email: u.email, role: u.role, restaurantIds: u.restaurantIds, mustChangePassword: u.mustChangePassword, sessionId: s!.id });
      if (access.perms.length && staff.mustChangePassword) throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Changez votre mot de passe initial pour continuer.');
      if (access.perms.length && !access.perms.some((p) => staff.can(p))) throw forbidden();
      req.staff = staff;
      return true;
    }
    const s = await findSession(this.db, req.cookies?.[CUSTOMER_COOKIE], 'CUSTOMER');
    req.customer = s && (await this.db.manager.findOneBy(Customer, { id: s.subjectId, status: 'ACTIVE' }));
    if (access?.kind === 'customer' && !req.customer) throw new AppError(401, 'UNAUTHENTICATED', 'Connexion requise.');
    return true;
  }
}
export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().staff as StaffCtx);
export const Cust = createParamDecorator((_: unknown, ctx: ExecutionContext) => (ctx.switchToHttp().getRequest().customer ?? null) as Customer | null);
