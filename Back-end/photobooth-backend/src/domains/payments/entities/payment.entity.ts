import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { UserSubscription } from '../../commerce/subscriptions/entities/user-subscription.entity';
import { decimalTransformer } from '../../../core/transformers/decimal.transformer';

export enum PaymentStatus {
  PENDING = 'pending',
  PAID = 'paid',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  REFUNDED = 'refunded',
}

export enum PaymentTargetType {
  BOOKING = 'booking',
  SUBSCRIPTION = 'subscription',
}

@Entity('payment')
@Index('idx_payment_target_status', ['target_type', 'status', 'created_at'])
@Index('idx_payment_account_created', ['account_id', 'created_at'])
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Phân loại đích giao dịch đa hình: booking (đặt lịch sự kiện) | subscription (gói thuê bao) */
  @Column({
    type: 'enum',
    enum: PaymentTargetType,
    default: PaymentTargetType.BOOKING,
  })
  target_type: PaymentTargetType;

  /** Tài khoản thực hiện thanh toán */
  @Column({ type: 'uuid', nullable: true })
  account_id: string | null;

  @ManyToOne(() => Account, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'account_id' })
  account: Account | null;

  /** Quan hệ 1-1 với Booking (null nếu giao dịch là Subscription) */
  @Column({ type: 'uuid', unique: true, nullable: true })
  booking_id: string | null;

  @OneToOne(() => Booking, (booking) => booking.payment, {
    nullable: true,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'booking_id' })
  booking: Booking | null;

  /** Liên kết sang UserSubscription khi target_type = subscription */
  @Column({ type: 'uuid', nullable: true })
  subscription_id: string | null;

  @ManyToOne(() => UserSubscription, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'subscription_id' })
  subscription: UserSubscription | null;

  /** Khóa chống tạo giao dịch lặp ở tầng Database */
  @Column({ type: 'varchar', length: 128, unique: true, nullable: true })
  idempotency_key: string | null;

  /** Dữ liệu đối soát (Proration credit, số ngày cộng dồn, gói gốc...) */
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  /** Mã link thanh toán phía cổng thanh toán (unique, có thể null khi chưa tạo link) */
  @Column({ type: 'varchar', length: 255, unique: true, nullable: true })
  payment_link_id: string | null;

  /** Mã giao dịch phía ZaloPay / Cổng thanh toán (zp_trans_id hoặc app_trans_id) */
  @Column({ type: 'varchar', length: 255, nullable: true })
  transaction_id: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, transformer: decimalTransformer })
  amount: number;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDING })
  status: PaymentStatus;

  @Column({ type: 'timestamptz', nullable: true })
  paid_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
