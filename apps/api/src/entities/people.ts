import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Base } from './base';
import { Role } from './enums';

@Entity('customers')
@Index(['email'], { unique: true, where: '"email" IS NOT NULL' })
@Index(['phone'], { unique: true, where: '"phone" IS NOT NULL' })
export class Customer extends Base {
  @Column() firstName: string;
  @Column() lastName: string;
  @Column({ type: 'text', nullable: true }) email: string | null;
  @Column({ type: 'text', nullable: true }) phone: string | null;
  @Column({ default: false }) emailVerified: boolean;
  @Column({ default: false }) phoneVerified: boolean;
  @Column({ type: 'text', nullable: true, select: false }) passwordHash: string | null;
  @Column({ default: 'PENDING' }) status: 'PENDING' | 'ACTIVE' | 'BLOCKED' | 'ANONYMIZED';
  @Column({ default: 'fr' }) locale: string;
  @Column({ default: false }) marketingEmail: boolean;
  @Column({ default: false }) marketingSms: boolean;
  @Column({ type: 'timestamptz', nullable: true }) consentAt: Date | null;
  @Column({ type: 'uuid', nullable: true }) favoriteRestaurantId: string | null;
  @Column('uuid', { array: true, default: '{}' }) favoriteProductIds: string[];
}

@Entity('customer_addresses')
export class CustomerAddress extends Base {
  @Index() @Column('uuid') customerId: string;
  @ManyToOne(() => Customer, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'customerId' }) customer?: Customer;
  @Column() label: string;
  @Column() line: string;
  @Column() sector: string;
  @Column({ type: 'text', nullable: true }) details: string | null;
  @Column({ type: 'double precision', nullable: true }) lat: number | null;
  @Column({ type: 'double precision', nullable: true }) lng: number | null;
  @Column({ default: false }) isDefault: boolean;
}

@Entity('staff_users')
export class StaffUser extends Base {
  @Column({ unique: true }) email: string;
  @Column() name: string;
  @Column({ select: false }) passwordHash: string;
  @Column({ type: 'enum', enum: Role }) role: Role;
  /** Portée ; ignorée pour les rôles globaux. */
  @Column('uuid', { array: true, default: '{}' }) restaurantIds: string[];
  @Column({ default: true }) active: boolean;
  @Column({ default: true }) mustChangePassword: boolean;
}

@Entity('sessions')
export class Session extends Base {
  @Column({ unique: true }) tokenHash: string;
  @Column() subjectType: 'CUSTOMER' | 'STAFF';
  @Index() @Column('uuid') subjectId: string;
  @Column('timestamptz') expiresAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) revokedAt: Date | null;
  @Column({ type: 'text', nullable: true }) userAgent: string | null;
}

@Entity('otp_codes')
export class OtpCode extends Base {
  @Index() @Column('uuid') customerId: string;
  @Column() purpose: 'VERIFY' | 'RESET';
  @Column() channel: 'EMAIL' | 'SMS';
  @Column() codeHash: string;
  @Column('timestamptz') expiresAt: Date;
  @Column({ default: 0 }) attempts: number;
  @Column({ type: 'timestamptz', nullable: true }) usedAt: Date | null;
}
