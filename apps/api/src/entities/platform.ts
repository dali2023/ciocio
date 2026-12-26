import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { Base, I18n } from './base';

export type PageType = 'PAGE' | 'NEWS' | 'RECIPE' | 'COURSE';
/** Recette : durées, parts, difficulté, ingrédients (un par ligne). Formation : date, durée, lieu, prix en millimes, places. */
export type PageDetails = {
  specialist?: string | null; prepMinutes?: number | null; cookMinutes?: number | null; servings?: number | null; difficulty?: 'EASY' | 'MEDIUM' | 'HARD' | null; ingredients?: I18n | null; productSlug?: string | null;
  startsAt?: string | null; durationMinutes?: number | null; place?: string | null; price?: number | null; seats?: number | null; level?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | null; full?: boolean;
};
@Entity('content_pages')
export class ContentPage extends Base {
  @Column({ type: 'varchar', default: 'PAGE' }) type: PageType;
  @Column({ unique: true }) slug: string;
  @Column({ type: 'jsonb' }) title: I18n;
  @Column({ type: 'jsonb', nullable: true }) excerpt: I18n | null;
  /** Markdown */
  @Column({ type: 'jsonb' }) body: I18n;
  @Column({ type: 'jsonb', nullable: true }) details: PageDetails | null;
  /** Blocs de la page, dans l'ordre d'affichage (voir PageBlockDto). */
  @Column({ type: 'jsonb', nullable: true }) blocks: Record<string, unknown>[] | null;
  @Column({ type: 'text', nullable: true }) image: string | null;
  @Column({ type: 'jsonb', nullable: true }) seoDescription: I18n | null;
  @Column({ default: false }) published: boolean;
  @Column({ type: 'timestamptz', nullable: true }) publishAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) unpublishAt: Date | null;
}
@Entity('banners')
export class Banner extends Base {
  @Column({ type: 'jsonb' }) title: I18n;
  @Column({ type: 'jsonb', nullable: true }) subtitle: I18n | null;
  @Column({ type: 'jsonb', nullable: true }) cta: I18n | null;
  @Column({ type: 'text', nullable: true }) link: string | null;
  @Column({ type: 'text', nullable: true }) image: string | null;
  /** Code promo annoncé : affiché seulement tant qu'il est réellement utilisable. */
  @Column({ type: 'text', nullable: true }) couponCode: string | null;
  @Column({ default: false }) festive: boolean;
  @Column({ default: 0 }) sortOrder: number;
  @Column({ default: false }) published: boolean;
  @Column({ type: 'timestamptz', nullable: true }) publishAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) unpublishAt: Date | null;
}
@Entity('redirects')
export class Redirect extends Base {
  @Column({ unique: true }) fromPath: string;
  @Column() toPath: string;
}
@Entity('reviews')
export class Review extends Base {
  @Column() author: string;
  @Column({ type: 'uuid', nullable: true }) restaurantId: string | null;
  @Column('smallint') rating: number;
  @Column() text: string;
  @Column({ default: false }) published: boolean;
}
@Entity('contact_messages')
export class ContactMessage extends Base {
  @Column() name: string;
  @Column() email: string;
  @Column({ type: 'text', nullable: true }) phone: string | null;
  @Column() category: string;
  @Column() message: string;
  @Column({ default: false }) handled: boolean;
}
@Entity('site_settings')
export class SiteSetting {
  @PrimaryColumn() key: string;
  @Column({ type: 'jsonb' }) value: Record<string, unknown>;
}
@Entity('notifications')
@Index(['status', 'nextAttemptAt'])
export class Notification extends Base {
  @Column() channel: 'EMAIL' | 'SMS';
  @Column() recipient: string;
  @Column() template: string;
  @Column({ type: 'text', nullable: true }) subject: string | null;
  @Column() body: string;
  @Column({ default: 'PENDING' }) status: 'PENDING' | 'SENT' | 'SKIPPED' | 'DEAD';
  @Column({ default: 0 }) attempts: number;
  @Column({ type: 'timestamptz', default: () => 'now()' }) nextAttemptAt: Date;
  @Column({ type: 'text', nullable: true }) error: string | null;
  @Column({ type: 'text', nullable: true }) entity: string | null;
  @Column({ type: 'uuid', nullable: true }) entityId: string | null;
}
/** Outbox transactionnelle : événements métier destinés aux intégrations (POS futur). */
@Entity('outbox_events')
@Index(['status', 'nextAttemptAt'])
export class OutboxEvent extends Base {
  @Column() type: string;
  @Column({ type: 'uuid', nullable: true }) restaurantId: string | null;
  @Column({ type: 'jsonb' }) payload: Record<string, unknown>;
  @Column({ default: 'PENDING' }) status: 'PENDING' | 'DONE' | 'DEAD';
  @Column({ default: 0 }) attempts: number;
  @Column({ type: 'timestamptz', default: () => 'now()' }) nextAttemptAt: Date;
  @Column({ type: 'text', nullable: true }) error: string | null;
}
@Entity('audit_logs')
@Index(['entity', 'entityId'])
export class AuditLog extends Base {
  @Column() actor: string;
  @Column() action: string;
  @Column() entity: string;
  @Column({ type: 'text', nullable: true }) entityId: string | null;
  @Column({ type: 'uuid', nullable: true }) restaurantId: string | null;
  @Column({ type: 'jsonb', nullable: true }) before: unknown;
  @Column({ type: 'jsonb', nullable: true }) after: unknown;
}
