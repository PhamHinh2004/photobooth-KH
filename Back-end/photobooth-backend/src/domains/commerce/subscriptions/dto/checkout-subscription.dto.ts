import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CheckoutSubscriptionDto {
  @ApiProperty({ description: 'UUID của gói thuê bao cần đăng ký / gia hạn / nâng cấp' })
  @IsUUID()
  plan_id: string;
}

export class CancelSubscriptionDto {
  @ApiPropertyOptional({ description: 'Lý do hủy gia hạn gói thuê bao' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
