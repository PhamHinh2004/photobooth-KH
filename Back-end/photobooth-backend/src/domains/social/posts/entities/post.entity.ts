import {
  Entity, Column, PrimaryGeneratedColumn, ManyToOne,
  CreateDateColumn, JoinColumn, Check, Index
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';
import { SessionResult } from '../../../photobooth/session-results/entities/session-result.entity';

export enum PostStatus {
  PENDING = 'pending',
  PUBLISHED = 'published',
  HIDDEN = 'hidden',
  REJECTED = 'rejected',
}

@Entity('posts')
@Check(`"rating" IS NULL OR ("rating" >= 1 AND "rating" <= 5)`)
export class Post {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column()
  account_id: string;

  @ManyToOne(() => SessionResult)
  @JoinColumn({ name: 'session_id' })
  session: SessionResult;

  @Column()
  session_id: string;

  @Column({ type: 'text', nullable: true })
  caption: string | null;

  @Column({ type: 'jsonb', nullable: true })
  style_tags: string[] | null;

  @Column({ type: 'double precision', nullable: true })
  rating: number | null;

  @Column()
  cover_image_url: string;

  @Column({ default: 0 })
  likes_count: number;

  @Column({ default: 0 })
  repost_count: number;

  @Column({ default: 0 })
  comments_count: number;

  @Column({ default: 0 })
  saves_count: number;

  @Column({ default: 0 })
  views_count: number;

  @Column({ default: 0 })
  use_frame_count: number;

  @Column({ default: 0 })
  shares_count: number;

  @Index()
  @Column({ type: 'double precision', default: 0 })
  trending_score: number;

  @Column({ type: 'int', nullable: true })
  trending_rank: number | null;

  @Column({ default: false })
  is_trending: boolean;

  @Column({ type: 'enum', enum: PostStatus, default: PostStatus.PUBLISHED })
  status: PostStatus;

  @Column({ default: false })
  is_pinned: boolean;

  @Column({ type: 'varchar', length: 20, default: 'clear' })
  moderation_status: 'clear' | 'review' | 'approved' | 'rejected';

  @Column({ type: 'text', nullable: true })
  moderation_reason: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  moderation_reviewed_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
