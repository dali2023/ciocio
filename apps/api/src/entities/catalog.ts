import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, Unique } from 'typeorm';
import { Base, I18n, MONEY } from './base';
import { Restaurant } from './restaurant';

@Entity('categories')
export class Category extends Base {
  @Column({ unique: true }) slug: string;
  @Column({ type: 'jsonb' }) name: I18n;
  @Column({ type: 'uuid', nullable: true }) parentId: string | null;
  @ManyToOne(() => Category, { onDelete: 'RESTRICT', nullable: true }) @JoinColumn({ name: 'parentId' }) parent?: Category;
  @Column({ type: 'text', nullable: true }) image: string | null;
  @Column({ default: 0 }) sortOrder: number;
  @Column({ default: true }) active: boolean;
  @Column({ type: 'text', nullable: true }) externalId: string | null;
}

@Entity('products')
export class Product extends Base {
  @Column({ unique: true }) sku: string;
  @Column({ unique: true }) slug: string;
  @Column({ type: 'jsonb' }) name: I18n;
  @Column({ type: 'jsonb', nullable: true }) description: I18n | null;
  @Index() @Column('uuid') categoryId: string;
  @ManyToOne(() => Category, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'categoryId' }) category?: Category;
  @Column('text', { array: true, default: '{}' }) images: string[];
  @Column('text', { array: true, default: '{}' }) allergens: string[];
  @Column({ type: 'jsonb', nullable: true }) nutrition: Record<string, string> | null;
  @Column({ default: 'ACTIVE' }) status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  @Column({ default: false }) featured: boolean;
  @Column({ default: 0 }) sortOrder: number;
  @Column({ type: 'text', nullable: true }) externalId: string | null;
  @OneToMany(() => OptionGroup, (g) => g.product) optionGroups?: OptionGroup[];
}

@Entity('restaurant_products')
@Unique(['restaurantId', 'productId'])
@Check('"price" >= 0')
export class RestaurantProduct extends Base {
  @Column('uuid') restaurantId: string;
  @ManyToOne(() => Restaurant, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'restaurantId' }) restaurant?: Restaurant;
  @Index() @Column('uuid') productId: string;
  @ManyToOne(() => Product, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'productId' }) product?: Product;
  @Column(MONEY) price: number;
  /** visible : affiché au catalogue ; available : commandable (CAT-02). */
  @Column({ default: true }) visible: boolean;
  @Column({ default: true }) available: boolean;
  @Column({ default: true }) pickup: boolean;
  @Column({ default: true }) delivery: boolean;
  @Column({ type: 'int', nullable: true }) prepMinutes: number | null;
  @Column({ type: 'timestamptz', nullable: true }) availableFrom: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) availableTo: Date | null;
}

@Entity('option_groups')
export class OptionGroup extends Base {
  @Index() @Column('uuid') productId: string;
  @ManyToOne(() => Product, (p) => p.optionGroups, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'productId' }) product?: Product;
  @Column({ default: 'OPTION' }) kind: 'VARIANT' | 'OPTION';
  @Column({ type: 'jsonb' }) name: I18n;
  @Column({ default: 0 }) min: number;
  @Column({ default: 1 }) max: number;
  @Column({ default: 0 }) sortOrder: number;
  /** Le groupe ne s'applique que si cette option (d'un autre groupe) est choisie. */
  @Column({ type: 'uuid', nullable: true }) dependsOnOptionId: string | null;
  @OneToMany(() => ProductOption, (o) => o.group) options?: ProductOption[];
}

@Entity('product_options')
export class ProductOption extends Base {
  @Index() @Column('uuid') groupId: string;
  @ManyToOne(() => OptionGroup, (g) => g.options, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'groupId' }) group?: OptionGroup;
  @Column({ type: 'jsonb' }) name: I18n;
  @Column({ ...MONEY, default: 0 }) priceDelta: number;
  @Column({ default: true }) active: boolean;
  @Column({ default: 0 }) sortOrder: number;
}
