import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SubscriptionTier } from '../../../../core/enums/subscription-tier.enum';
import { decimalTransformer } from '../../../../core/transformers/decimal.transformer';

@Entity('subscription_plan')
export class SubscriptionPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Mã định danh gói cố định: PLUS_7D, PLUS_30D, PRO_30D, PRO_365D */
  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: SubscriptionTier })
  tier: SubscriptionTier;

  /** Số ngày hiệu lực của chu kỳ (VD: 7, 30, 365) */
  @Column({ type: 'int' })
  duration_days: number;

  /** Giá niêm yết VNĐ */
  @Column({ type: 'decimal', precision: 12, scale: 2, transformer: decimalTransformer })
  price: number;

  /** Phần trăm ưu đãi giảm thêm khi đặt lịch sự kiện Photobooth (VD: Pro = 5%) */
  @Column({ type: 'int', default: 0 })
  booking_discount_pct: number;

  /** Số mẫu frame sự kiện miễn phí tặng thêm khi đặt Booking */
  @Column({ type: 'int', default: 0 })
  free_extra_frames: number;

  /** Danh sách mô tả đặc quyền hiển thị trên UI */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  features: string[];

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
