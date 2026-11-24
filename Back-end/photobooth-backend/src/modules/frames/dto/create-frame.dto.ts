import { IsEnum, IsNumber, IsOptional, IsString, IsUUID, IsBoolean } from 'class-validator';
import { Transform } from 'class-transformer';
import { SessionTypeSupported, FrameAspectRatio, SubscriptionTier } from '../entities/frame.entity';

export class CreateFrameDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsEnum(FrameAspectRatio)
  aspect_ratio?: FrameAspectRatio;

  @IsOptional()
  @IsEnum(SessionTypeSupported)
  session_type_supported?: SessionTypeSupported = SessionTypeSupported.BOTH;

  @IsOptional()
  @IsEnum(SubscriptionTier)
  required_tier?: SubscriptionTier = SubscriptionTier.FREE;

  @IsOptional()
  @IsNumber()
  @Transform(({ value }) => Number(value))
  sort_order?: number = 0;

  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  is_active?: boolean = false;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value as boolean | undefined;
  })
  @IsBoolean()
  is_booking_only?: boolean = false;

  // Gửi dạng JSON string, parse trong Controller
  @IsString()
  layout_config: string;

  @IsOptional()
  @IsUUID()
  @Transform(({ value }) => (value === '' || value === 'null' ? undefined : value))
  type_style_id?: string;
}
