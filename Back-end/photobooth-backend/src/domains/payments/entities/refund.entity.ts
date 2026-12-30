import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Payment } from './payment.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { decimalTransformer } from '../../../core/transformers/decimal.transformer';

export enum RefundStatus {
  PENDING = 'pending',
  PROCESSED = 'processed',
  REJECTED = 'rejected',
}

@Entity('refund')
export class Refund {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Quan hệ 1-1: mỗi booking hoàn tiền tối đa 1 lần */
  @Column({ type: 'uuid', unique: true })
  booking_id: string;

  @OneToOne(() => Booking, (booking) => booking.refund, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  @Column({ type: 'uuid', unique: true })
  payment_id: string;

  @OneToOne(() => Payment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'payment_id' })
  payment: Payment;

  @Column({ type: 'decimal', precision: 12, scale: 2, transformer: decimalTransformer })
  amount: number;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'enum', enum: RefundStatus, default: RefundStatus.PENDING })
  status: RefundStatus;

  /** Admin/Staff xử lý hoàn tiền — null khi chưa xử lý */
  @Column({ type: 'uuid', nullable: true })
  processed_by: string | null;

  @ManyToOne(() => Account, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'processed_by' })
  processed_by_account: Account | null;

  @Column({ type: 'timestamptz', nullable: true })
  processed_at: Date | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
