import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { Base, I18n, MONEY } from './base';
import { Service } from './enums';

/** Paramètres opérationnels propres à un restaurant. Montants en millimes. */
export interface RestaurantSettings {
  pickupEnabled: boolean; deliveryEnabled: boolean; reservationsEnabled: boolean; guestCheckout: boolean;
  payOnReceipt: boolean; payOnline: boolean;
  minOrder: number; prepMinutes: number; slotMinutes: number; ordersPerSlot: number; orderMaxDays: number;
  customerCancelUntil: 'PENDING_ACCEPTANCE' | 'ACCEPTED'; requirePickupCode: boolean; requireDeliveryCode: boolean;
  resSlotMinutes: number; resDurationMinutes: number; resCapacity: number; resMaxParty: number;
  resMinLeadMinutes: number; resMaxDays: number; resReplyHours: number;
}
export const DEFAULT_SETTINGS: RestaurantSettings = {
  pickupEnabled: false, deliveryEnabled: false, reservationsEnabled: false, guestCheckout: true, payOnReceipt: true, payOnline: false,
  minOrder: 0, prepMinutes: 30, slotMinutes: 15, ordersPerSlot: 5, orderMaxDays: 7,
  customerCancelUntil: 'PENDING_ACCEPTANCE', requirePickupCode: true, requireDeliveryCode: false,
  resSlotMinutes: 30, resDurationMinutes: 90, resCapacity: 40, resMaxParty: 10, resMinLeadMinutes: 120, resMaxDays: 60, resReplyHours: 4,
};

@Entity('restaurants')
export class Restaurant extends Base {
  @Column({ unique: true }) code: string;
  @Column({ unique: true }) slug: string;
  @Column({ type: 'jsonb' }) name: I18n;
  @Column({ type: 'jsonb', nullable: true }) description: I18n | null;
  @Column() address: string;
  @Column() city: string;
  @Column({ type: 'double precision', nullable: true }) lat: number | null;
  @Column({ type: 'double precision', nullable: true }) lng: number | null;
  /** Adresse d'intégration Google Maps de la fiche de la boutique. */
  @Column({ type: 'text', nullable: true }) mapEmbed: string | null;
  @Column({ type: 'text', nullable: true }) phone: string | null;
  @Column({ type: 'text', nullable: true }) email: string | null;
  @Column({ type: 'text', nullable: true }) image: string | null;
  @Column({ default: 'Africa/Tunis' }) timezone: string;
  @Column({ default: 'ACTIVE' }) status: 'ACTIVE' | 'INACTIVE';
  @Column({ default: 0 }) sortOrder: number;
  @Column({ type: 'jsonb' }) settings: RestaurantSettings;
  @Column({ type: 'text', nullable: true }) externalId: string | null;
}

@Entity('restaurant_hours')
@Index(['restaurantId', 'service', 'weekday'])
export class RestaurantHours extends Base {
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column({ type: 'enum', enum: Service }) service: Service;
  /** ISO : 1 = lundi … 7 = dimanche */
  @Column('smallint') weekday: number;
  @Column({ length: 5 }) open: string;
  /** Si close <= open, la plage se termine le lendemain. */
  @Column({ length: 5 }) close: string;
}

@Entity('restaurant_closures')
export class RestaurantClosure extends Base {
  @Index() @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column({ type: 'enum', enum: Service, nullable: true }) service: Service | null;
  @Column('timestamptz') startsAt: Date;
  @Column('timestamptz') endsAt: Date;
  @Column({ type: 'text', nullable: true }) reason: string | null;
}

@Entity('delivery_zones')
export class DeliveryZone extends Base {
  @Index() @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column() name: string;
  @Column() type: 'SECTORS' | 'RADIUS' | 'POLYGON';
  @Column('text', { array: true, default: '{}' }) sectors: string[];
  @Column({ type: 'double precision', nullable: true }) radiusKm: number | null;
  /** [[lat, lng], …] */
  @Column({ type: 'jsonb', nullable: true }) polygon: [number, number][] | null;
  @Column(MONEY) fee: number;
  @Column({ ...MONEY, default: 0 }) minOrder: number;
  @Column({ default: 45 }) etaMinutes: number;
  @Column({ default: true }) active: boolean;
}

@Entity('restaurant_categories')
@Unique(['restaurantId', 'categoryId'])
export class RestaurantCategory extends Base {
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Column('uuid') categoryId: string;
  @Column({ default: true }) enabled: boolean;
}
