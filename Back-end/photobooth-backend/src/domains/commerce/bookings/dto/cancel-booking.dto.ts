import { IsNotEmpty, IsString } from 'class-validator';

export class CancelBookingDto {
  @IsNotEmpty({ message: 'Vui lòng cung cấp lý do hủy lịch chụp' })
  @IsString()
  reason: string;
}
