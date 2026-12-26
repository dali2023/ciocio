import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, Unique } from 'typeorm';
import { Base, I18n, MONEY } from './base';
import { LoyaltyType, ReservationStatus } from './enums';
import { Customer } from './people';
import { Restaurant } from './restaurant';

@Entity('reservations')
@Index(['restaurantId', 'startsAt'])
@Check('"partySize" > 0')
export class Reservation extends Base {
  @Column({ unique: true }) number: string;
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Index() @Column({ type: 'uuid', nullable: true }) customerId: string | null;
  @ManyToOne(() => Customer, { onDelete: 'RESTRICT', nullable: true }) @JoinColumn({ name: 'customerId' }) customer?: Customer;
  @Column('timestamptz') startsAt: Date;
  @Column('timestamptz') endsAt: Date;
  @Column() partySize: number;
  @Column({ type: 'enum', enum: ReservationStatus, default: ReservationStatus.PENDING }) status: ReservationStatus;
  @Column() contactName: string;
  @Column() contactPhone: string;
  @Column({ type: 'text', nullable: true }) contactEmail: string | null;
  @Column({ default: 'fr' }) locale: string;
  @Column({ type: 'text', nullable: true }) comment: string | null;
  @Column({ type: 'text', nullable: true }) internalNote: string | null;
  @Column({ type: 'text', nullable: true }) customerMessage: string | null;
  @Column() trackingToken: string;
  @OneToMany(() => ReservationEvent, (e) => e.reservation) events?: ReservationEvent[];
}

@Entity('reservation_events')
export class ReservationEvent extends Base {
  @Index() @Column('uuid') reservationId: string;
  @ManyToOne(() => Reservation, (r) => r.events, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'reservationId' }) reservation?: Reservation;
  @Column() actor: string;
  @Column({ type: 'text', nullable: true }) fromStatus: string | null;
  @Column() toStatus: string;
  @Column({ type: 'text', nullable: true }) reason: string | null;
  @Column({ type: 'jsonb', nullable: true }) changes: Record<string, unknown> | null;
}

@Entity('loyalty_programs')
export class LoyaltyProgram extends Base {
  @Column({ type: 'uuid', unique: true }) restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column({ default: false }) active: boolean;
  /** Points gagnés par tranche de `earnPer` millimes d'achats éligibles (hors livraison, après remise). */
  @Column({ default: 1 }) earnPoints: number;
  @Column({ ...MONEY, default: 1000 }) earnPer: number;
  @Column({ default: 'FLOOR' }) rounding: 'FLOOR' | 'ROUND';
  @Column({ ...MONEY, default: 0 }) minEligible: number;
  /** Expiration du solde après N jours sans mouvement ; null = jamais. */
  @Column({ type: 'int', nullable: true }) expiryDays: number | null;
}

@Entity('loyalty_rewards')
export class LoyaltyReward extends Base {
  @Index() @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column({ type: 'jsonb' }) name: I18n;
  @Column() points: number;
  @Column(MONEY) discount: number;
  @Column({ ...MONEY, default: 0 }) minCart: number;
  @Column({ default: true }) active: boolean;
}

@Entity('loyalty_accounts')
@Unique(['customerId', 'restaurantId'])
@Check('"balance" >= 0')
export class LoyaltyAccount extends Base {
  @Column('uuid') customerId: string;
  @ManyToOne(() => Customer, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'customerId' }) customer?: Customer;
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column({ default: 0 }) balance: number;
}

/** Journal immuable : un trigger PostgreSQL interdit UPDATE et DELETE. */
@Entity('loyalty_transactions')
@Unique(['accountId', 'reference'])
export class LoyaltyTransaction extends Base {
  @Column('uuid') accountId: string;
  @ManyToOne(() => LoyaltyAccount, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'accountId' }) account?: LoyaltyAccount;
  @Column({ type: 'uuid', nullable: true }) orderId: string | null;
  @Column({ type: 'enum', enum: LoyaltyType }) type: LoyaltyType;
  @Column() points: number;
  @Column() reference: string;
  @Column({ type: 'text', nullable: true }) reason: string | null;
  @Column() actor: string;
}
