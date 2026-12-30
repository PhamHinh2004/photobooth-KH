import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Account } from '../../../identity/accounts/entities/account.entity';

export enum DriveExportStatus {
  PENDING = 'PENDING',
  UPLOADING = 'UPLOADING',
  DONE = 'DONE',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
}

export enum DriveShareMode {
  MEMBERS = 'MEMBERS',
  LINK = 'LINK',
}

export type DriveExportSourceType = 'room' | 'booking';

@Entity('drive_export')
@Unique(['source_type', 'source_id'])
export class DriveExport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  source_type: DriveExportSourceType;

  @Column({ type: 'uuid' })
  source_id: string;

  @Column({
    type: 'enum',
    enum: DriveExportStatus,
    enumName: 'drive_export_status',
    default: DriveExportStatus.PENDING,
  })
  status: DriveExportStatus;

  @Column({
    type: 'enum',
    enum: DriveShareMode,
    enumName: 'drive_share_mode',
    default: DriveShareMode.MEMBERS,
  })
  share_mode: DriveShareMode;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  shared_emails: string[];

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  unshared_emails: string[];

  @Column({ type: 'text', nullable: true })
  drive_folder_id: string | null;

  @Column({ type: 'text', nullable: true })
  drive_folder_url: string | null;

  @Column({ type: 'int', default: 0 })
  total_files: number;

  @Column({ type: 'int', default: 0 })
  uploaded_files: number;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  expires_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  reminded_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @Column({ type: 'uuid' })
  requested_by: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requested_by' })
  requester: Account;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finished_at: Date | null;
}
