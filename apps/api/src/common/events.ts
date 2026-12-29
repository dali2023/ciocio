import { EntityManager } from 'typeorm';
import { AuditLog, OutboxEvent } from '../entities';

export type OpsEvent = { kind: 'order' | 'reservation' | 'ticket'; action: string; restaurantId: string | null; id: string; number: string; status: string };
/** Transactionnel : diffusé aux écrans (SSE) seulement après COMMIT, quelle que soit l'instance API. */
export const notifyOps = (em: EntityManager, e: OpsEvent) => em.query(`SELECT pg_notify('ops', $1)`, [JSON.stringify(e)]);
export const emitDomain = (em: EntityManager, type: string, restaurantId: string | null, payload: Record<string, unknown>) =>
  em.insert(OutboxEvent, { type, restaurantId, payload: payload as any });
export const audit = (em: EntityManager, actor: string, action: string, entity: string, entityId: string | null, restaurantId: string | null, before?: unknown, after?: unknown) =>
  em.insert(AuditLog, { actor, action, entity, entityId, restaurantId, before: (before ?? null) as any, after: (after ?? null) as any });
/** Verrou transactionnel nommé (contrôles de capacité). */
export const lock = (em: EntityManager, key: string) => em.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [key]);
