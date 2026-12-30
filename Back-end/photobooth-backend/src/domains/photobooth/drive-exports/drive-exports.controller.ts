import { Public } from '../../../core/decorators/public.decorator';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Role } from '../../../core/enums/role.enum';
import { DriveExportsService } from './drive-exports.service';
import {
  AdminQueryDriveExportsDto,
  CreateDriveExportDto,
  ExtendDriveExportDto,
  UpdateDriveShareModeDto,
} from './dto/drive-export.dto';
import { DriveExportSourceType } from './entities/drive-export.entity';
@Controller('drive-exports')
export class DriveExportsController {
  constructor(private readonly driveExportsService: DriveExportsService) {}

  @Get('admin/list')
  listForAdmin(
    @Query() query: AdminQueryDriveExportsDto,
    @CurrentUser() user: { id: string; role?: Role },
  ) {
    return this.driveExportsService.listForAdmin(query, user);
  }

  @Post('admin/cleanup')
  @HttpCode(HttpStatus.OK)
  runCleanupByAdmin(@CurrentUser() user: { id: string; role?: Role }) {
    return this.driveExportsService.runCleanupByAdmin(user);
  }

  @Delete('admin/:id')
  deleteFolderEarlyByAdmin(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string; role?: Role },
  ) {
    return this.driveExportsService.deleteFolderEarlyByAdmin(id, user);
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  requestExport(
    @CurrentUser() user: { id: string; role?: Role },
    @Body() dto: CreateDriveExportDto,
  ) {
    return this.driveExportsService.requestByUser(
      dto.sourceType,
      dto.sourceId,
      user,
      dto.shareMode,
    );
  }

  @Get('by-source/:type/:id')
  getBySource(
    @Param('type') type: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string; role?: Role },
  ) {
    if (type !== 'room' && type !== 'booking') {
      throw new BadRequestException(
        'Loại nguồn không hợp lệ (chỉ hỗ trợ room hoặc booking)',
      );
    }
    return this.driveExportsService.getBySource(
      type as DriveExportSourceType,
      id,
      user,
    );
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  retry(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string; role?: Role },
  ) {
    return this.driveExportsService.retry(id, user);
  }

  @Patch(':id/share-mode')
  updateShareMode(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDriveShareModeDto,
    @CurrentUser() user: { id: string; role?: Role },
  ) {
    return this.driveExportsService.updateShareMode(id, dto.shareMode, user);
  }

  @Patch(':id/extend')
  extend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ExtendDriveExportDto,
    @CurrentUser() user: { id: string; role?: Role },
  ) {
    return this.driveExportsService.extend(id, dto.days, user);
  }
}

@Public()
@Controller('internal')
export class InternalDriveCleanupController {
  constructor(
    private readonly driveExportsService: DriveExportsService,
    private readonly cfg: ConfigService,
  ) {}

  @Post('drive-cleanup')
  @HttpCode(HttpStatus.OK)
  async cleanup(@Headers('x-cron-secret') providedSecret?: string) {
    const expectedSecret = this.cfg.get<string>('CRON_SECRET') || '';
    if (!expectedSecret || !providedSecret) {
      throw new UnauthorizedException('Invalid cron secret');
    }

    const expectedBuf = Buffer.from(expectedSecret, 'utf8');
    const providedBuf = Buffer.from(providedSecret, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !timingSafeEqual(expectedBuf, providedBuf)
    ) {
      throw new UnauthorizedException('Invalid cron secret');
    }

    return this.driveExportsService.cleanup(20);
  }
}
