// frames/entities/frame.entity.ts
import {
  Entity, Column, PrimaryGeneratedColumn, ManyToOne,
  CreateDateColumn, UpdateDateColumn, JoinColumn, Index
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';
import { TypeStyle } from '../../type-styles/entities/type-style.entity';
import { SubscriptionTier } from '../../../../core/enums/subscription-tier.enum';

export { SubscriptionTier };

export enum SessionTypeSupported {
  SINGLE = 'single',
  GROUP = 'group',
  BOTH = 'both',
}

export enum FrameAspectRatio {
  GRID_2X2 = '2x2',
  STRIP_1X4 = '1x4',
  GRID_2X3 = '2x3',
  GRID_3X2 = '3x2',
  GRID_3X3 = '3x3', // Ghi là 3x3 nhưng layout có thể là 3x2
  GRID_4X2 = '4x2',
  GRID_2X4 = '2x4',
  GRID_2X4_VERTICAL = '2x4_vertical',
  GRID_2X4_HORIZONTAL = '2x4_horizontal',
  LAYOUT_5_3_2 = '5_3_2',
  LAYOUT_5_2_3 = '5_2_3',
  LAYOUT_7_4_3 = '7_4_3',
  LAYOUT_7_3_4 = '7_3_4',
}

@Entity('frame')
@Index('idx_frame_rating', ['rating'], { where: 'is_active = true' })
@Index('idx_frame_required_tier', ['required_tier'], { where: 'is_active = true' })
export class Frame {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column()
  image_url: string;

  @Column({ nullable: true })
  thumbnail_url?: string;

  @Column()
  width: number;

  @Column()
  height: number;

  @Column({ type: 'enum', enum: FrameAspectRatio, nullable: true })
  aspect_ratio?: FrameAspectRatio;

  @Column({ type: 'enum', enum: SessionTypeSupported, default: SessionTypeSupported.BOTH })
  session_type_supported: SessionTypeSupported;

  @Column({ type: 'jsonb' })
  layout_config: {
    canvas_width: number;
    canvas_height: number;
    slots: { x: number; y: number; width: number; height: number }[];
  };

  @Column({ type: 'double precision', default: 0 })
  rating: number;

  @Column({ type: 'int', default: 0 })
  rating_count: number;

  @Column({ default: false })
  is_active: boolean;

  /** Frame thiết kế riêng cho đơn đặt lịch sự kiện (ẩn khỏi danh sách chụp công cộng) */
  @Column({ default: false })
  is_booking_only: boolean;

  /** Hạng thuê bao tối thiểu cần để sử dụng frame: free | plus | pro */
  @Column({ type: 'enum', enum: SubscriptionTier, default: SubscriptionTier.FREE })
  required_tier: SubscriptionTier;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: 0 })
  usage_count: number;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'created_by' })
  created_by: Account;

  @Column({ type: 'uuid', nullable: true })
  type_style_id?: string | null;

  @ManyToOne(() => TypeStyle, (typeStyle) => typeStyle.frames, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'type_style_id' })
  type_style?: TypeStyle | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}