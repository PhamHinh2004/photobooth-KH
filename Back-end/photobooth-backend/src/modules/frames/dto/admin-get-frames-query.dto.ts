import { IsOptional, IsString, IsEnum, IsNumber, Min, Max, IsIn, IsBoolean } from 'class-validator';
import { Type, Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { SessionTypeSupported, FrameAspectRatio, SubscriptionTier } from '../entities/frame.entity';

export class AdminGetFramesQueryDto {
  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm theo tên frame' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: SubscriptionTier, description: 'Lọc theo hạng thuê bao: free, plus, pro' })
  @IsOptional()
  @IsEnum(SubscriptionTier)
  requiredTier?: SubscriptionTier;

  @ApiPropertyOptional({ description: 'Lọc theo ID của Type Style hoặc "unassigned" cho frame chưa phân loại' })
  @IsOptional()
  @IsString()
  typeStyleId?: string;

  @ApiPropertyOptional({ enum: SessionTypeSupported, description: 'Lọc theo phiên chụp hỗ trợ' })
  @IsOptional()
  @IsEnum(SessionTypeSupported)
  sessionType?: SessionTypeSupported;

  @ApiPropertyOptional({ enum: FrameAspectRatio, description: 'Lọc theo tỷ lệ khung hình' })
  @IsOptional()
  @IsEnum(FrameAspectRatio)
  aspectRatio?: FrameAspectRatio;

  @ApiPropertyOptional({ description: 'Lọc theo trạng thái kích hoạt (true/false)' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Lọc theo frame riêng cho booking sự kiện (true/false)' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  @IsBoolean()
  isBookingOnly?: boolean;

  @ApiPropertyOptional({ description: 'Trang hiện tại (bắt đầu từ 1)', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: 'Số lượng phần tử mỗi trang', default: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 12;

  @ApiPropertyOptional({
    description: 'Trường sắp xếp',
    enum: ['created_at', 'usage_count', 'rating', 'sort_order', 'name'],
    default: 'sort_order',
  })
  @IsOptional()
  @IsIn(['created_at', 'usage_count', 'rating', 'sort_order', 'name'])
  sortBy?: string = 'sort_order';

  @ApiPropertyOptional({ description: 'Thứ tự sắp xếp', enum: ['ASC', 'DESC'], default: 'ASC' })
  @IsOptional()
  @IsIn(['ASC', 'DESC', 'asc', 'desc'])
  sortOrder?: 'ASC' | 'DESC' | 'asc' | 'desc' = 'ASC';
}
