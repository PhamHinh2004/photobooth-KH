import { IsBoolean, IsEnum, IsOptional, IsString } from 'class-validator';
import { BookingStatus } from '../entities/booking.entity';

export class UpdateBookingStatusDto {
  @IsOptional()
  @IsEnum(BookingStatus, { message: 'Trạng thái booking không hợp lệ' })
  status?: BookingStatus;

  @IsOptional()
  @IsBoolean()
  album_delivered?: boolean;

  @IsOptional()
  @IsString()
  note?: string;
}
