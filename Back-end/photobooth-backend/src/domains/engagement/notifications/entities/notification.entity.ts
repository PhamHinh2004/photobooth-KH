import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';

export enum NotificationType {
  POST_COMMENTED = 'post_commented',
  COMMENT_REPLIED = 'comment_replied',
  POST_LIKED = 'post_liked',
  COMMENT_LIKED = 'comment_liked',
  POST_REPOSTED = 'post_reposted',
  ROOM_PARTICIPANT_JOINED = 'room_participant_joined',
  ROOM_COUNTDOWN_STARTED = 'room_countdown_started',
  ROOM_MEDIA_READY = 'room_media_ready',
  GIFT_READY = 'gift_ready',
  SYSTEM_ANNOUNCEMENT = 'system_announcement',
  ADMIN_FEEDBACK_REPLIED = 'admin_feedback_replied',
  POST_TRENDING = 'post_trending',
  /** Bài viết đạt mốc 100 lượt xem đầu tiên */
  POST_VIEW_MILESTONE = 'post_view_milestone',
  /** Bài viết bị hạ bậc / rớt khỏi Top xu hướng hoặc tụt hạng trong Top 10 */
  POST_RANK_DECREASED = 'post_rank_decreased',
  /** Bài viết thăng hạng trong Top xu hướng (vd từ #07 lên #06, #03 lên #02) */
  POST_RANK_INCREASED = 'post_rank_increased',
  BOOKING_CONFIRMED = 'booking_confirmed',
  BOOKING_CANCELLED = 'booking_cancelled',
  BOOKING_EXPIRED = 'booking_expired',
  BOOKING_REFUNDED = 'booking_refunded',
  BOOKING_PRESTART_REMINDER = 'booking_prestart_reminder',
  FRAME_RELEASED = 'frame_released',
  FRAME_ACTIVATED = 'frame_activated',
  FRAME_DEACTIVATED = 'frame_deactivated',
  CHAT_HANDOFF_REQUESTED = 'chat_handoff_requested',
  CHAT_ADMIN_REPLIED = 'chat_admin_replied',
  CHAT_RESOLVED = 'chat_resolved',
  SUBSCRIPTION_ACTIVATED = 'subscription_activated',
  SUBSCRIPTION_CANCELLED = 'subscription_cancelled',
  SUBSCRIPTION_EXPIRING_SOON = 'subscription_expiring_soon',
  SUBSCRIPTION_EXPIRED = 'subscription_expired',
  ALBUM_READY = 'album_ready',
  ALBUM_EXPIRING = 'album_expiring',
  ALBUM_FAILED = 'album_failed',
  ALBUM_EXPIRED = 'album_expired',
}

@Entity('notification')
@Index(['recipient_account_id', 'is_read', 'created_at'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Người nhận thông báo */
  @Column({ type: 'uuid' })
  recipient_account_id: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_account_id' })
  recipient: Account;

  /** Người gây ra hành động — null nếu là thông báo hệ thống (admin broadcast) */
  @Column({ type: 'uuid', nullable: true })
  actor_account_id: string | null;

  @ManyToOne(() => Account, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_account_id' })
  actor: Account | null;

  @Column({ type: 'varchar', length: 50, default: NotificationType.POST_LIKED })
  type: NotificationType;

  /** Tiêu đề hiển thị */
  @Column({ type: 'varchar', length: 255 })
  title: string;

  /** Nội dung hiển thị */
  @Column({ type: 'text', nullable: true })
  message: string | null;

  /** Đối tượng liên quan — đa hình, không cố định FK sang 1 bảng duy nhất */
  @Column({ type: 'varchar', length: 50, nullable: true })
  entity_type: string | null; // 'post' | 'comment' | 'room' | 'gift' | 'booking' | 'frame' | null

  @Column({ type: 'varchar', length: 255, nullable: true })
  entity_id: string | null;

  /** Đường dẫn FE điều hướng khi bấm vào thông báo, vd "/reviews/abc-123" hoặc "/capture?frameId=xyz" */
  @Column({ type: 'varchar', length: 500, nullable: true })
  action_url: string | null;

  @Column({ type: 'boolean', default: false })
  is_read: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  read_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
