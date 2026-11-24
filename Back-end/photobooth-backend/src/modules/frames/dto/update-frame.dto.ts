import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SessionTypeSupported, FrameAspectRatio, SubscriptionTier } from '../entities/frame.entity';

export class UpdateFrameDto {
  @ApiPropertyOptional({ description: 'Tên frame', example: 'Sweet Moments V2' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: SubscriptionTier, description: 'Hạng thuê bao tối thiểu: free, plus, pro' })
  @IsOptional()
  @IsEnum(SubscriptionTier)
  required_tier?: SubscriptionTier;

  @ApiPropertyOptional({ enum: FrameAspectRatio, description: 'Tỷ lệ khung hình' })
  @IsOptional()
  @IsEnum(FrameAspectRatio)
  aspect_ratio?: FrameAspectRatio;

  @ApiPropertyOptional({ enum: SessionTypeSupported, description: 'Phiên chụp hỗ trợ: single, group, both' })
  @IsOptional()
  @IsEnum(SessionTypeSupported)
  session_type_supported?: SessionTypeSupported;

  @ApiPropertyOptional({ description: 'Thứ tự hiển thị (nhỏ hơn xếp trước)' })
  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => (value !== undefined && value !== null && value !== '' ? Number(value) : undefined))
  sort_order?: number;

  @ApiPropertyOptional({ description: 'Trạng thái hoạt động (bật/tắt hiển thị)' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  is_active?: boolean;

  @ApiPropertyOptional({ description: 'Frame thiết kế riêng cho đơn đặt lịch (ẩn khỏi thư viện công cộng)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value as boolean | undefined;
  })
  @IsBoolean()
  is_booking_only?: boolean;

  @ApiPropertyOptional({
    description: 'Cấu hình canvas và các ô slot ảnh. Có thể gửi dạng JSON string hoặc Object',
    example: '{"canvas_width":1024,"canvas_height":1536,"slots":[{"x":50,"y":50,"width":400,"height":600}]}',
  })
  @IsOptional()
  layout_config?: any;

  @ApiPropertyOptional({ description: 'UUID của Type Style (phong cách), truyền null hoặc rỗng để gỡ bỏ', nullable: true })
  @IsOptional()
  @Transform(({ value }) => (value === '' || value === 'null' ? null : value))
  @IsUUID()
  type_style_id?: string | null;
}
