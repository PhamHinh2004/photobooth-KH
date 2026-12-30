import { IsUUID, IsEnum, IsOptional } from 'class-validator';
import { GifType } from '../entities/gif.entity';

export class CreateGifDto {
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @IsOptional()
  @IsEnum(GifType)
  gifType?: GifType;
}
