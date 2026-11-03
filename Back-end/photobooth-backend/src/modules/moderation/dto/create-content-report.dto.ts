import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ReportTargetType } from '../entities/content-report.entity';

export enum ContentReportReason {
  SPAM = 'spam',
  ABUSE = 'abuse',
  PROFANITY = 'profanity',
  HARASSMENT = 'harassment',
  OTHER = 'other',
}

export class CreateContentReportDto {
  @IsEnum(ReportTargetType)
  target_type: ReportTargetType;

  @IsUUID()
  target_id: string;

  @IsEnum(ContentReportReason)
  reason: ContentReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;
}
