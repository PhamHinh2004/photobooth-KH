import { Public } from '../../../core/decorators/public.decorator';
import {
  Controller,
  Post,
  Get,
  Param,
  Delete,
  UploadedFiles,
  UseInterceptors,
  Body,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiConsumes, ApiBody } from '@nestjs/swagger';

import { OptionalJwtAuthGuard } from '../../../core/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Role } from '../../../core/enums/role.enum';
import { Account } from '../../identity/accounts/entities/account.entity';
import {
  Booking,
  BookingStatus,
} from '../../commerce/bookings/entities/booking.entity';
import {
  evaluateBookingCaptureWindow,
  getBookingCaptureEarlyMinutes,
  getBookingCaptureGraceMinutes,
} from '../../commerce/bookings/booking-capture-window.util';
import { StorageService } from '../../../infrastructure/storage/storage.service';
import { RecordingsService } from './recordings.service';
import { CreateRecordingDto } from './dto/create-recording.dto';
import { RecordingStatus } from './entities/recording.entity';

@ApiTags('Recordings')
@Controller('recordings')
export class RecordingsController {
  constructor(
    private readonly storageService: StorageService,
    private readonly recordingsService: RecordingsService,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Upload file Recording lên R2 và tạo record DB' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        accountId: { type: 'string', example: 'uuid-cua-account' },
        bookingId: {
          type: 'string',
          example: 'uuid-cua-booking (tùy chọn cho Admin Booth)',
        },
        file: { type: 'string', format: 'binary' },
        thumbnail: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: 'file', maxCount: 1 },
      { name: 'thumbnail', maxCount: 1 },
    ]),
  )
  async create(
    @Body() dto: CreateRecordingDto,
    @UploadedFiles()
    files: { file?: Express.Multer.File[]; thumbnail?: Express.Multer.File[] },
    @CurrentUser() currentUser?: Account | null,
  ) {
    const file = files.file?.[0];
    const thumbnail = files.thumbnail?.[0];

    if (!file) {
      throw new BadRequestException('Vui lòng upload file video recording');
    }

    let folderPrefix = `recordings/${dto.accountId}`;
    if (dto.bookingId) {
      if (!currentUser) {
        throw new UnauthorizedException(
          'Cần đăng nhập tài khoản Admin để lưu video cho booking',
        );
      }
      if (currentUser.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Chỉ Admin mới có quyền lưu video vào ca booking',
        );
      }
      const booking = await this.bookingRepo.findOne({
        where: { id: dto.bookingId },
      });
      if (!booking) {
        throw new NotFoundException('Không tìm thấy đơn đặt lịch');
      }
      if (
        booking.status !== BookingStatus.CONFIRMED &&
        booking.status !== BookingStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Đơn đặt lịch đang ở trạng thái "${booking.status}", không thể lưu video`,
        );
      }
      const captureWindow = evaluateBookingCaptureWindow(
        booking,
        new Date(),
        getBookingCaptureEarlyMinutes(
          this.configService.get('BOOKING_CAPTURE_EARLY_MINUTES'),
        ),
        getBookingCaptureGraceMinutes(
          this.configService.get('BOOKING_CAPTURE_GRACE_MINUTES'),
        ),
      );
      if (!captureWindow.isWithinWindow) {
        throw new BadRequestException(
          captureWindow.reason ||
            'Chưa đến khung giờ chụp của đơn đặt lịch này',
        );
      }
      folderPrefix = `bookings/${booking.id}/recordings`;
    } else if (!dto.accountId) {
      throw new BadRequestException(
        'accountId là bắt buộc khi không chụp theo booking',
      );
    }

    const fileUrl = await this.storageService.uploadFile(
      folderPrefix,
      file.buffer,
      this.extractExt(file.originalname),
    );

    let thumbnailUrl: string | null = null;
    if (thumbnail) {
      thumbnailUrl = await this.storageService.uploadFile(
        folderPrefix,
        thumbnail.buffer,
        this.extractExt(thumbnail.originalname),
      );
    }

    return this.recordingsService.create({
      file_url: fileUrl,
      thumbnail_url: thumbnailUrl,
      file_size_bytes: file.size,
      status: RecordingStatus.READY,
    });
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết 1 file Recording' })
  findOne(@Param('id') id: string) {
    return this.recordingsService.findOne(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa record Recording' })
  remove(@Param('id') id: string) {
    return this.recordingsService.remove(id);
  }

  private extractExt(filename: string): string {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop()! : 'mp4';
  }
}
