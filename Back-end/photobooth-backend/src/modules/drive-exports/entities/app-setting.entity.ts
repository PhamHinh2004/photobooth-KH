import { Entity, PrimaryColumn, Column } from 'typeorm';

@Entity('app_setting')
export class AppSetting {
  @PrimaryColumn({ type: 'text' })
  key: string;

  @Column({ type: 'text' })
  value: string;
}
