import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';
import { ChatMessage } from './chat-message.entity';

export enum ChatMode {
  AI = 'ai',
  WAITING_ADMIN = 'waiting_admin',
  ADMIN = 'admin',
  RESOLVED = 'resolved',
}

export enum HandoffCategory {
  BOOKING = 'booking',
  PAYMENT = 'payment',
  REFUND = 'refund',
  COMPLAINT = 'complaint',
  OTHER = 'other',
}

@Entity('chat_sessions')
@Index(['mode', 'handoffRequestedAt'])
@Index(['assignedAdminId', 'mode'])
@Index(['accountId', 'lastMessageAt'])
export class ChatSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ type: 'varchar', length: 255, default: 'Cuộc trò chuyện mới' })
  title: string;

  @Column({
    type: 'varchar',
    length: 30,
    default: ChatMode.AI,
  })
  mode: ChatMode;

  @Column({
    name: 'handoff_category',
    type: 'varchar',
    length: 50,
    nullable: true,
  })
  handoffCategory: HandoffCategory | null;

  @Column({
    name: 'handoff_reason',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  handoffReason: string | null;

  @Column({
    name: 'handoff_requested_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  handoffRequestedAt: Date | null;

  @Column({ name: 'assigned_admin_id', type: 'uuid', nullable: true })
  assignedAdminId: string | null;

  @ManyToOne(() => Account, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_admin_id' })
  assignedAdmin: Account | null;

  @Column({ name: 'booking_id', type: 'varchar', length: 100, nullable: true })
  bookingId: string | null;

  @Column({
    name: 'resolved_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  resolvedAt: Date | null;

  @Column({
    name: 'last_message_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  lastMessageAt: Date | null;

  @Column({
    name: 'user_last_read_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  userLastReadAt: Date | null;

  @Column({
    name: 'admin_last_read_at',
    type: 'timestamp with time zone',
    nullable: true,
  })
  adminLastReadAt: Date | null;

  @OneToMany(() => ChatMessage, (message) => message.session, { cascade: true })
  messages: ChatMessage[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamp with time zone' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp with time zone' })
  updatedAt: Date;
}
