import { IsOptional, IsUUID } from 'class-validator';

export class CreateRecordingDto {
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsUUID()
  bookingId?: string;
}
