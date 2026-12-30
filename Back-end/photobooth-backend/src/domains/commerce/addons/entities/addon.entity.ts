import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../../../core/transformers/decimal.transformer';

export enum AddonCategory {
  EQUIPMENT = 'equipment',
  DESIGN = 'design',
  PROPS = 'props',
  DIGITAL = 'digital',
  PREMIUM = 'premium',
  BASE_PRICING = 'base_pricing',
  TRAVEL_FEE = 'travel_fee',
}

export const CUSTOMER_ADDON_CATEGORIES: AddonCategory[] = [
  AddonCategory.EQUIPMENT,
  AddonCategory.DESIGN,
  AddonCategory.PROPS,
  AddonCategory.DIGITAL,
  AddonCategory.PREMIUM,
];

export const PRICING_ADDON_CATEGORIES: AddonCategory[] = [
  AddonCategory.BASE_PRICING,
  AddonCategory.TRAVEL_FEE,
];

export const BOOKING_PRICING_CODES = {
  HOURLY_RATE: 'BOOKING_HOURLY_RATE',
  EXTRA_FRAME_FEE: 'BOOKING_EXTRA_FRAME_FEE',
  TRAVEL_HCM_OUTER: 'TRAVEL_HCM_OUTER',
  TRAVEL_HCM_INNER: 'TRAVEL_HCM_INNER',
  TRAVEL_NEARBY_SOUTH: 'TRAVEL_NEARBY_SOUTH',
  TRAVEL_NORTH: 'TRAVEL_NORTH',
  TRAVEL_OTHER_PROVINCES: 'TRAVEL_OTHER_PROVINCES',
} as const;

export const PROTECTED_SYSTEM_ADDON_CODES: string[] = [
  BOOKING_PRICING_CODES.HOURLY_RATE,
  BOOKING_PRICING_CODES.EXTRA_FRAME_FEE,
  BOOKING_PRICING_CODES.TRAVEL_OTHER_PROVINCES,
];

@Entity('addon')
export class Addon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80, nullable: true, unique: true })
  code: string | null;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  price: number;

  @Column({ type: 'varchar', length: 50, default: AddonCategory.EQUIPMENT })
  category: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  tag: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  icon_url: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_free: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
