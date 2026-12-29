import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, Unique } from 'typeorm';
import { Base, I18n, MONEY } from './base';
import { Customer } from './people';
import { Restaurant } from './restaurant';

export const TICKET_CATEGORIES = ['general', 'commande', 'reservation', 'formation', 'franchise', 'recrutement'] as const;
export const TICKET_STATUSES = ['NEW', 'OPEN', 'WAITING', 'RESOLVED'] as const;
export const PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

/** Demande d'un client : formulaire, inscription à une formation, problème sur une commande, appel noté par l'équipe. */
@Entity('tickets')
@Index(['status', 'dueAt'])
export class Ticket extends Base {
  @Column({ unique: true }) number: string;
  @Column({ default: 'WEB' }) source: 'WEB' | 'STAFF' | 'JOURNEY';
  @Column() category: string;
  @Column() subject: string;
  /** NEW : jamais ouverte ; OPEN : à traiter ; WAITING : réponse envoyée, au client de jouer. */
  @Column({ default: 'NEW' }) status: TicketStatus;
  @Column({ default: 'NORMAL' }) priority: Priority;
  @Column() name: string;
  @Index() @Column({ type: 'text', nullable: true }) email: string | null;
  @Column({ type: 'text', nullable: true }) phone: string | null;
  @Column({ default: 'fr' }) locale: string;
  @Index() @Column({ type: 'uuid', nullable: true }) customerId: string | null;
  @Index() @Column({ type: 'uuid', nullable: true }) restaurantId: string | null;
  @Column({ type: 'uuid', nullable: true }) orderId: string | null;
  @Column({ type: 'uuid', nullable: true }) reservationId: string | null;
  @Column({ type: 'uuid', nullable: true }) assigneeId: string | null;
  /** Échéance de la première réponse ; vide tant qu'aucun délai n'est réglé. */
  @Column({ type: 'timestamptz', nullable: true }) dueAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) lateNotifiedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) firstReplyAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) resolvedAt: Date | null;
  @Column({ type: 'smallint', nullable: true }) rating: number | null;
  @Column({ type: 'text', nullable: true }) ratingComment: string | null;
  @Column() token: string;
  /** Qui consulte la fiche en ce moment : { idEmploye: { name, at, typing } }. */
  @Column({ type: 'jsonb', default: {} }) viewers: Record<string, { name: string; at: string; typing: boolean }>;
  @OneToMany(() => TicketMessage, (m) => m.ticket) messages?: TicketMessage[];
}
@Entity('ticket_messages')
export class TicketMessage extends Base {
  @Index() @Column('uuid') ticketId: string;
  @ManyToOne(() => Ticket, (t) => t.messages, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'ticketId' }) ticket?: Ticket;
  @Column() author: 'CLIENT' | 'STAFF' | 'SYSTEM';
  @Column() name: string;
  @Column({ type: 'uuid', nullable: true }) staffId: string | null;
  @Column() body: string;
  /** Note de l'équipe, jamais montrée au client. */
  @Column({ default: false }) internal: boolean;
}

export const TRIGGERS = ['customer.registered', 'order.first', 'order.completed', 'order.failed', 'reservation.completed', 'customer.inactive'] as const;
export type Trigger = (typeof TRIGGERS)[number];
export const CONDITIONS = ['ordered', 'orders_min', 'spent_min', 'loyalty_min', 'opened_ticket', 'shop'] as const;
export type JourneyStep = {
  id: string; type: 'wait' | 'email' | 'sms' | 'if' | 'task'; days?: number; hours?: number;
  subject?: I18n; text?: I18n; link?: string; cta?: I18n; coupon?: string;
  cond?: (typeof CONDITIONS)[number]; value?: number; shopId?: string; yes?: JourneyStep[]; no?: JourneyStep[];
};
/** Parcours client automatique : un déclencheur, puis des étapes. */
@Entity('journeys')
export class Journey extends Base {
  @Column() name: string;
  @Column() trigger: Trigger;
  /** Jours sans commande, pour le déclencheur « client inactif ». */
  @Column({ type: 'int', nullable: true }) inactiveDays: number | null;
  @Column('uuid', { array: true, default: '{}' }) restaurantIds: string[];
  @Column({ type: 'jsonb', default: [] }) steps: JourneyStep[];
  /** Le client sort du parcours dès qu'il passe une nouvelle commande. */
  @Column({ default: false }) exitOnOrder: boolean;
  @Column({ default: false }) active: boolean;
  /** Seuls les événements postérieurs à la première activation font entrer un client. */
  @Column({ type: 'timestamptz', nullable: true }) activatedAt: Date | null;
}
/** Passage d'un client dans un parcours. */
@Entity('journey_runs')
@Unique(['journeyId', 'customerId', 'key'])
@Index(['status', 'nextAt'])
export class JourneyRun extends Base {
  @Column('uuid') journeyId: string;
  @ManyToOne(() => Journey, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'journeyId' }) journey?: Journey;
  @Index() @Column('uuid') customerId: string;
  @ManyToOne(() => Customer, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'customerId' }) customer?: Customer;
  @Column() key: string;
  @Column({ type: 'uuid', nullable: true }) restaurantId: string | null;
  /** Étapes restantes, copiées à l'entrée : modifier un parcours ne change pas ceux déjà commencés. */
  @Column({ type: 'jsonb', default: [] }) queue: JourneyStep[];
  @Column({ default: 'RUNNING' }) status: 'RUNNING' | 'DONE' | 'EXITED';
  @Column({ type: 'timestamptz', default: () => 'now()' }) nextAt: Date;
  @Column() token: string;
}
@Entity('journey_logs')
export class JourneyLog extends Base {
  @Index() @Column('uuid') journeyId: string;
  @ManyToOne(() => JourneyRun, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'runId' }) run?: JourneyRun;
  @Index() @Column('uuid') runId: string;
  @Column() stepId: string;
  @Column() result: string;
}
/** Objectif de ventes nettes d'une boutique pour un mois (AAAA-MM). */
@Entity('sales_targets')
@Unique(['restaurantId', 'month'])
export class SalesTarget extends Base {
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column() month: string;
  @Column(MONEY) amount: number;
}
