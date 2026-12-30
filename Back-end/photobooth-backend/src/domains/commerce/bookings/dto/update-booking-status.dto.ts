import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { BookingStatus } from '../entities/booking.entity';
import { DriveShareMode } from '../../../photobooth/drive-exports/entities/drive-export.entity';

export class UpdateBookingStatusDto {
  @IsOptional()
  @IsEnum(BookingStatus, { message: 'Trạng thái booking không hợp lệ' })
  status?: BookingStatus;

  @IsOptional()
  @IsBoolean()
  album_delivered?: boolean;

  @IsOptional()
  @IsEnum(DriveShareMode, { message: 'Chế độ chia sẻ Google Drive không hợp lệ' })
  share_mode?: DriveShareMode;

  @IsOptional()
  @IsBoolean()
  auto_export_drive?: boolean;

  @IsOptional()
  @IsString()
  note?: string;
}
