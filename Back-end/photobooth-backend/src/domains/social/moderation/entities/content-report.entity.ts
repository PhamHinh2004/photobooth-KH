import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';

export enum ReportTargetType {
  POST = 'post',
  COMMENT = 'comment',
}

export enum ReportStatus {
  OPEN = 'open',
  RESOLVED = 'resolved',
}

@Entity('content_reports')
@Unique(['target_type', 'target_id', 'reporter_account_id'])
@Index(['target_type', 'target_id', 'status'])
export class ContentReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  target_type: ReportTargetType;

  @Column({ type: 'uuid' })
  target_id: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'reporter_account_id' })
  reporter: Account;

  @Column({ type: 'uuid' })
  reporter_account_id: string;

  @Column({ type: 'varchar', length: 40 })
  reason: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  details: string | null;

  @Column({ type: 'varchar', length: 20, default: ReportStatus.OPEN })
  status: ReportStatus;

  @Column({ type: 'varchar', length: 20, nullable: true })
  decision: 'approved' | 'rejected' | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
