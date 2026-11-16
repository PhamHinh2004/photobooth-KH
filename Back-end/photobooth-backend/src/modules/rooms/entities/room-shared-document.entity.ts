import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Room } from './room.entity';

export type SharedEditObject =
  | {
      id: string;
      type: 'sticker';
      value: string;
      x: number;
      y: number;
      fontSize: number;
      rotation: number;
      flipX?: boolean;
      createdBy: string;
    }
  | {
      id: string;
      type: 'text';
      value: string;
      x: number;
      y: number;
      fontSize: number;
      color: string;
      fontFamily?: string;
      fontWeight?: number;
      rotation: number;
      flipX?: boolean;
      createdBy: string;
    }
  | {
      id: string;
      type: 'image';
      value: string;
      x: number;
      y: number;
      fontSize: number;
      rotation: number;
      flipX?: boolean;
      createdBy: string;
    };

export type SharedEditDraft =
  | Omit<Extract<SharedEditObject, { type: 'sticker' }>, 'createdBy'>
  | Omit<Extract<SharedEditObject, { type: 'text' }>, 'createdBy'>
  | Omit<Extract<SharedEditObject, { type: 'image' }>, 'createdBy'>;

export enum SharedDocumentStatus {
  EDITING = 'editing',
  FINALIZED = 'finalized',
}

@Entity('room_shared_documents')
export class RoomSharedDocument {
  @PrimaryColumn({ type: 'uuid', name: 'room_id' })
  roomId: string;

  @OneToOne(() => Room, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'room_id' })
  room: Room;

  @Column({ name: 'base_image_url', type: 'varchar', length: 1000 })
  baseImageUrl: string;

  @Column({ name: 'frame_image_url', type: 'varchar', length: 1000 })
  frameImageUrl: string;

  @Column({ name: 'base_includes_frame', type: 'boolean', default: false })
  baseIncludesFrame: boolean;

  @Column({ name: 'frame_id', type: 'uuid' })
  frameId: string;

  @Column({ name: 'recording_id', type: 'uuid', nullable: true })
  recordingId: string | null;

  @Column({ name: 'gif_id', type: 'uuid', nullable: true })
  gifId: string | null;

  @Column({ name: 'canvas_width', type: 'integer' })
  canvasWidth: number;

  @Column({ name: 'canvas_height', type: 'integer' })
  canvasHeight: number;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  objects: SharedEditObject[];

  @Column({ type: 'integer', default: 0 })
  seq: number;

  @Column({
    type: 'varchar',
    length: 12,
    default: SharedDocumentStatus.EDITING,
  })
  status: SharedDocumentStatus;

  @Column({ name: 'edit_ends_at', type: 'timestamptz' })
  editEndsAt: Date;

  @Column({
    name: 'final_image_url',
    type: 'varchar',
    length: 1000,
    nullable: true,
  })
  finalImageUrl: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
