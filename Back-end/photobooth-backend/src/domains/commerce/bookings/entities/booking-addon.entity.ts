import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Booking } from './booking.entity';
import { Addon } from '../../addons/entities/addon.entity';
import { decimalTransformer } from '../../../../core/transformers/decimal.transformer';

@Entity('booking_addon')
export class BookingAddon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  booking_id: string;

  @ManyToOne(() => Booking, (booking) => booking.booking_addons, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  @Column({ type: 'uuid', nullable: true })
  addon_id: string | null;

  @ManyToOne(() => Addon, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'addon_id' })
  addon: Addon | null;

  @Column({
    type: 'decimal',
    precision: 12,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  price_at_booking: number;

  @Column({ type: 'varchar', length: 255 })
  addon_name_snapshot: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
