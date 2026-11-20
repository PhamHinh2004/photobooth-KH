import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn } from 'typeorm';
import { DriveExport } from './drive-export.entity';

export type DriveExportItemStatus = 'PENDING' | 'DONE' | 'FAILED';

@Entity('drive_export_item')
export class DriveExportItem {
  @PrimaryColumn({ type: 'uuid' })
  export_id: string;

  @PrimaryColumn({ type: 'text' })
  photo_key: string;

  @Column({ type: 'text' })
  file_name: string;

  @Column({ type: 'text' })
  mime_type: string;

  @Column({ type: 'text', nullable: true })
  drive_file_id: string | null;

  @Column({ type: 'text', default: 'PENDING' })
  status: DriveExportItemStatus;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @ManyToOne(() => DriveExport, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'export_id' })
  drive_export: DriveExport;
}
