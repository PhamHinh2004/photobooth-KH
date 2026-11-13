import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AddonCategory } from '../entities/addon.entity';

export class CreateAddonDto {
  @IsNotEmpty({ message: 'Tên dịch vụ add-on không được để trống' })
  @IsString()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number = 0;

  @IsOptional()
  @IsEnum(AddonCategory, { message: 'Nhóm phân loại không hợp lệ' })
  category?: AddonCategory = AddonCategory.EQUIPMENT;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  tag?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  icon_url?: string;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  is_active?: boolean = true;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  is_free?: boolean = false;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sort_order?: number = 0;
}
