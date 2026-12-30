import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { RefundStatus } from '../../../payments/entities/refund.entity';

export class ProcessRefundDto {
  @IsNotEmpty({ message: 'Trạng thái xử lý hoàn tiền không được để trống' })
  @IsEnum(RefundStatus, { message: 'Trạng thái xử lý không hợp lệ (processed hoặc rejected)' })
  status: RefundStatus;

  @IsOptional()
  @IsString()
  note?: string;
}
