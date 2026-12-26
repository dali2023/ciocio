import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { Base, I18n, MONEY } from './base';
import { Fulfillment, OrderStatus, PaymentMethod, PaymentStatus } from './enums';
import { Customer } from './people';
import { Restaurant } from './restaurant';

@Entity('orders')
@Index(['restaurantId', 'status'])
@Index(['restaurantId', 'slotStart'])
@Check('"total" >= 0')
export class Order extends Base {
  @Column({ unique: true }) number: string;
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Index() @Column({ type: 'uuid', nullable: true }) customerId: string | null;
  @ManyToOne(() => Customer, { onDelete: 'RESTRICT', nullable: true }) @JoinColumn({ name: 'customerId' }) customer?: Customer;
  @Column({ default: 'WEB' }) channel: string;
  @Column({ type: 'enum', enum: Fulfillment }) fulfillment: Fulfillment;
  @Column({ type: 'enum', enum: OrderStatus }) status: OrderStatus;
  @Column({ type: 'enum', enum: PaymentMethod }) paymentMethod: PaymentMethod;
  @Column({ type: 'enum', enum: PaymentStatus }) paymentStatus: PaymentStatus;
  @Column() contactName: string;
  @Column() contactPhone: string;
  @Column({ type: 'text', nullable: true }) contactEmail: string | null;
  @Column({ default: 'fr' }) locale: string;
  @Column({ type: 'jsonb', nullable: true }) address: { line: string; sector: string; details?: string; lat?: number; lng?: number } | null;
  @Column({ type: 'uuid', nullable: true }) deliveryZoneId: string | null;
  @Column({ default: false }) asap: boolean;
  @Column('timestamptz') slotStart: Date;
  @Column({ type: 'text', nullable: true }) note: string | null;
  @Column(MONEY) subtotal: number;
  @Column({ ...MONEY, default: 0 }) deliveryFee: number;
  @Column({ ...MONEY, default: 0 }) discount: number;
  @Column(MONEY) total: number;
  @Column({ default: 'TND' }) currency: string;
  /** Copie figée des conditions de remise appliquées. */
  @Column({ type: 'jsonb', nullable: true }) discountSnapshot: Record<string, unknown> | null;
  @Column() handoverCode: string;
  @Column() trackingToken: string;
  @Column({ unique: true }) idempotencyKey: string;
  @Column() requestHash: string;
  @Column({ type: 'uuid', nullable: true }) courierId: string | null;
  @Column({ type: 'timestamptz', nullable: true }) readyAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) completedAt: Date | null;
  @Column({ type: 'text', nullable: true }) externalId: string | null;
  @OneToMany(() => OrderItem, (i) => i.order) items?: OrderItem[];
  @OneToMany(() => OrderEvent, (e) => e.order) events?: OrderEvent[];
}

@Entity('order_items')
@Check('"quantity" > 0')
export class OrderItem extends Base {
  @Index() @Column('uuid') orderId: string;
  @ManyToOne(() => Order, (o) => o.items, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'orderId' }) order?: Order;
  @Column('uuid') productId: string;
  @Column({ type: 'jsonb' }) product: { sku: string; name: I18n; image?: string; basePrice: number };
  @Column({ type: 'jsonb', default: [] }) options: { id: string; group: I18n; name: I18n; priceDelta: number }[];
  @Column() quantity: number;
  @Column(MONEY) unitPrice: number;
  @Column(MONEY) total: number;
  @Column({ type: 'text', nullable: true }) note: string | null;
}

@Entity('order_events')
export class OrderEvent extends Base {
  @Index() @Column('uuid') orderId: string;
  @ManyToOne(() => Order, (o) => o.events, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'orderId' }) order?: Order;
  @Column() actor: string;
  @Column({ type: 'text', nullable: true }) fromStatus: string | null;
  @Column() toStatus: string;
  @Column({ type: 'text', nullable: true }) reason: string | null;
}

@Entity('payments')
@Index(['provider', 'externalRef'], { unique: true, where: '"externalRef" IS NOT NULL' })
export class Payment extends Base {
  @Column({ type: 'uuid', unique: true }) orderId: string;
  @ManyToOne(() => Order, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'orderId' }) order?: Order;
  @Column() provider: string;
  @Column({ type: 'text', nullable: true }) externalRef: string | null;
  @Column({ type: 'text', nullable: true }) redirectUrl: string | null;
  @Column(MONEY) amount: number;
  @Column({ ...MONEY, default: 0 }) refundedAmount: number;
  @Column({ default: 'TND' }) currency: string;
  @Column({ type: 'enum', enum: PaymentStatus }) status: PaymentStatus;
  @Column({ type: 'timestamptz', nullable: true }) capturedAt: Date | null;
}

@Entity('refunds')
@Check('"amount" > 0')
export class Refund extends Base {
  @Index() @Column('uuid') paymentId: string;
  @ManyToOne(() => Payment, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'paymentId' }) payment?: Payment;
  @Column(MONEY) amount: number;
  @Column() reason: string;
  @Column({ default: 'PENDING' }) status: 'PENDING' | 'DONE';
  @Column({ type: 'text', nullable: true }) providerRef: string | null;
  @Column() actor: string;
}

@Entity('payment_webhooks')
@Index(['provider', 'eventId'], { unique: true })
export class PaymentWebhook extends Base {
  @Column() provider: string;
  @Column() eventId: string;
  @Column() type: string;
  @Column() externalRef: string;
}

@Entity('coupons')
export class Coupon extends Base {
  @Column({ unique: true }) code: string;
  @Column() label: string;
  @Column() type: 'PERCENT' | 'AMOUNT';
  /** Pourcentage (1–100) ou millimes selon le type. */
  @Column('int') value: number;
  @Column({ ...MONEY, nullable: true }) maxDiscount: number | null;
  @Column({ ...MONEY, default: 0 }) minCart: number;
  @Column('timestamptz') startsAt: Date;
  @Column('timestamptz') endsAt: Date;
  @Column({ type: 'int', nullable: true }) maxUses: number | null;
  @Column({ type: 'int', nullable: true }) maxPerCustomer: number | null;
  @Column('uuid', { array: true, default: '{}' }) restaurantIds: string[];
  @Column('uuid', { array: true, default: '{}' }) categoryIds: string[];
  @Column('uuid', { array: true, default: '{}' }) productIds: string[];
  @Column({ type: 'enum', enum: Fulfillment, nullable: true }) fulfillment: Fulfillment | null;
  @Column({ default: false }) newCustomersOnly: boolean;
  /** Cumul avec une récompense fidélité. */
  @Column({ default: false }) stackable: boolean;
  @Column({ default: true }) active: boolean;
}

@Entity('coupon_redemptions')
export class CouponRedemption extends Base {
  @Index() @Column('uuid') couponId: string;
  @Column({ type: 'uuid', unique: true }) orderId: string;
  @Column({ type: 'uuid', nullable: true }) customerId: string | null;
  @Column() phone: string;
  @Column({ default: false }) released: boolean;
}
