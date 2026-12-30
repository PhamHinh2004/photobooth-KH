import {
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import {
  DriveExportSourceType,
  DriveExportStatus,
  DriveShareMode,
} from '../entities/drive-export.entity';

export class CreateDriveExportDto {
  @IsIn(['room', 'booking'])
  sourceType: DriveExportSourceType;

  @IsUUID()
  sourceId: string;

  @IsOptional()
  @IsEnum(DriveShareMode)
  shareMode?: DriveShareMode;
}

export class UpdateDriveShareModeDto {
  @IsEnum(DriveShareMode)
  shareMode: DriveShareMode;
}

export class ExtendDriveExportDto {
  @IsInt()
  @Min(1)
  @Max(30)
  days: number;
}

export class AdminQueryDriveExportsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsEnum(DriveExportStatus)
  status?: DriveExportStatus;

  @IsOptional()
  @IsIn(['room', 'booking'])
  sourceType?: DriveExportSourceType;

  @IsOptional()
  @IsEnum(DriveShareMode)
  shareMode?: DriveShareMode;

  @IsOptional()
  @IsString()
  search?: string;
}
