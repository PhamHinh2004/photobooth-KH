import { IsOptional, IsString } from 'class-validator';

export class QueryAddonDto {
  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  is_active?: string;

  @IsOptional()
  @IsString()
  search?: string;
}
