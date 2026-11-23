import { IsArray, IsDateString, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CalculatePriceDto {
  @IsNotEmpty({ message: 'Thời gian bắt đầu không được để trống' })
  @IsDateString({}, { message: 'Thời gian bắt đầu phải là ISO datetime hợp lệ' })
  start_at: string;

  @IsNotEmpty({ message: 'Thời gian kết thúc không được để trống' })
  @IsDateString({}, { message: 'Thời gian kết thúc phải là ISO datetime hợp lệ' })
  end_at: string;

  @IsOptional()
  @IsString()
  district?: string;

  @IsOptional()
  @IsString()
  city?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  frame_ids?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  addon_ids?: string[];
}
