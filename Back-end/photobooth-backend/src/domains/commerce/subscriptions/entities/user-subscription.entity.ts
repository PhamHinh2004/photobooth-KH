import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';
import { SubscriptionPlan } from './subscription-plan.entity';
import { SubscriptionTier } from '../../../../core/enums/subscription-tier.enum';

export enum SubscriptionStatus {
  PENDING_PAYMENT = 'pending_payment',
  ACTIVE = 'active',
  /** Đã được nâng cấp giữa kỳ (Proration) sang gói cao hơn */
  SUPERSEDED = 'superseded',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

@Entity('user_subscription')
@Index('uq_account_single_active_sub', ['account_id'], {
  unique: true,
  where: "status = 'active'",
})
@Index('idx_user_sub_account_status', ['account_id', 'status'])
@Index('idx_user_sub_period_end', ['status', 'current_period_end'])
export class UserSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  account_id: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'uuid' })
  plan_id: string;

  @ManyToOne(() => SubscriptionPlan, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'plan_id' })
  plan: SubscriptionPlan;

  /** Snapshot hạng thành viên giúp đọc O(1) không cần join bảng plan */
  @Column({ type: 'enum', enum: SubscriptionTier })
  tier: SubscriptionTier;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.PENDING_PAYMENT,
  })
  status: SubscriptionStatus;

  @Column({ type: 'timestamptz', nullable: true })
  current_period_start: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  current_period_end: Date | null;

  /** Khách hủy gia hạn nhưng vẫn giữ quyền lợi tới hết current_period_end */
  @Column({ type: 'boolean', default: false })
  cancel_at_period_end: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'text', nullable: true })
  cancel_reason: string | null;

  /** Hạn 15 phút chờ thanh toán ZaloPay khi ở trạng thái pending_payment */
  @Column({ type: 'timestamptz', nullable: true })
  expires_hold_at: Date | null;

  /** Đánh dấu đã gửi thông báo nhắc sắp hết hạn trước 3 ngày */
  @Column({ type: 'boolean', default: false })
  expiring_notified: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
