import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';
import { decimalTransformer } from '../../../../core/transformers/decimal.transformer';
import { BookingFrame } from './booking-frame.entity';
import { BookingAddon } from './booking-addon.entity';
import { Payment } from '../../../payments/entities/payment.entity';
import { Refund } from '../../../payments/entities/refund.entity';

export enum BookingStatus {
  PENDING_PAYMENT = 'pending_payment',
  CONFIRMED = 'confirmed',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

@Entity('booking')
@Index(['status', 'blocked_start_at', 'blocked_end_at'])
@Index(['account_id', 'created_at'])
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Khách hàng đặt lịch */
  @Column({ type: 'uuid' })
  account_id: string;

  @ManyToOne(() => Account, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  /** Loại sự kiện (đám cưới, sinh nhật, tiệc công ty...) */
  @Column({ type: 'varchar', length: 100 })
  event_type: string;

  /** Dịch vụ / tiện ích đi kèm (mô tả tự do) */
  @Column({ type: 'text', nullable: true })
  add_on: string | null;

  /** Địa điểm tổ chức sự kiện */
  @Column({ type: 'text' })
  address: string;

  @Column({ type: 'timestamptz' })
  start_at: Date;

  @Column({ type: 'timestamptz' })
  end_at: Date;

  /** Khoảng thời gian bị chặn lịch (đã gồm setup + thu dọn / di chuyển) */
  @Column({ type: 'timestamptz' })
  blocked_start_at: Date;

  @Column({ type: 'timestamptz' })
  blocked_end_at: Date;

  @Column({ type: 'varchar', length: 255 })
  contact_name: string;

  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Tạm tính (chưa giảm giá, chưa phí di chuyển) */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: decimalTransformer })
  subtotal: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: decimalTransformer })
  discount_total: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: decimalTransformer })
  travel_fee: number;

  /** Tổng phí dịch vụ Add-ons đã chọn */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: decimalTransformer })
  addons_total: number;

  /** Tổng thanh toán = subtotal - discount_total + travel_fee */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: decimalTransformer })
  total: number;

  /** Snapshot cấu hình bảng giá tại thời điểm tạo đơn (đơn giá giờ, vùng phí di chuyển, ưu đãi...) */
  @Column({ type: 'jsonb', nullable: true })
  pricing_snapshot: Record<string, any> | null;

  @Column({ type: 'enum', enum: BookingStatus, default: BookingStatus.PENDING_PAYMENT })
  status: BookingStatus;

  /** Hạn giữ chỗ khi chờ thanh toán */
  @Column({ type: 'timestamptz' })
  expires_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  confirmed_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelled_at: Date | null;

  /** Thời điểm bàn giao album cho khách */
  @Column({ type: 'timestamptz', nullable: true })
  album_delivered_at: Date | null;

  /** Thời điểm hệ thống đã gửi thông báo nhắc Admin trước giờ chụp 15 phút */
  @Column({ type: 'timestamptz', nullable: true })
  admin_prestart_notified_at: Date | null;

  @Column({ type: 'text', nullable: true })
  cancel_reason: string | null;

  @OneToMany(() => BookingFrame, (bf) => bf.booking)
  booking_frames: BookingFrame[];

  @OneToMany(() => BookingAddon, (ba) => ba.booking)
  booking_addons: BookingAddon[];

  @OneToOne(() => Payment, (payment) => payment.booking)
  payment: Payment | null;

  @OneToOne(() => Refund, (refund) => refund.booking)
  refund: Refund | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
