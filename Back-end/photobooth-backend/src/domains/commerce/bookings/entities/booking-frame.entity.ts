import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { Booking } from './booking.entity';
import { Frame } from '../../../photobooth/frames/entities/frame.entity';

@Entity('booking_frame')
@Index(['booking_id', 'sort_order'])
export class BookingFrame {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  booking_id: string;

  @ManyToOne(() => Booking, (booking) => booking.booking_frames, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  /** Frame đã được duyệt cho sự kiện — null khi chưa duyệt */
  @Column({ type: 'uuid', nullable: true })
  approved_frame_id: string | null;

  @ManyToOne(() => Frame, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_frame_id' })
  approved_frame: Frame | null;

  /** Thứ tự hiển thị frame trong Booth của ca booking */
  @Column({ type: 'int', default: 0 })
  sort_order: number;

  /** Hạn chốt frame trước ngày sự kiện */
  @Column({ type: 'timestamptz', nullable: true })
  due_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
