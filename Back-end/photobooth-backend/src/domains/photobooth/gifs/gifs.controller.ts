import { Public } from '../../../core/decorators/public.decorator';
import {
  Controller,
  Post,
  Get,
  Param,
  Delete,
  UploadedFile,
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
import { FileInterceptor } from '@nestjs/platform-express';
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
import { GifsService } from './gifs.service';
import { CreateGifDto } from './dto/create-gif.dto';
import { GifType } from './entities/gif.entity';

@ApiTags('Gifs')
@Controller('gifs')
export class GifsController {
  constructor(
    private readonly storageService: StorageService,
    private readonly gifsService: GifsService,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({ summary: 'Upload file GIF lên R2 và tạo record DB' })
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
        gifType: { type: 'string', example: 'standard' },
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @Body() dto: CreateGifDto,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() currentUser?: Account | null,
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng upload file GIF');
    }

    let folderPrefix = `gifs/${dto.accountId}`;
    if (dto.bookingId) {
      if (!currentUser) {
        throw new UnauthorizedException(
          'Cần đăng nhập tài khoản Admin để lưu GIF cho booking',
        );
      }
      if (currentUser.role !== Role.ADMIN) {
        throw new ForbiddenException(
          'Chỉ Admin mới có quyền lưu GIF vào ca booking',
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
          `Đơn đặt lịch đang ở trạng thái "${booking.status}", không thể lưu GIF`,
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
      folderPrefix = `bookings/${booking.id}/gifs`;
    } else if (!dto.accountId) {
      throw new BadRequestException(
        'accountId là bắt buộc khi không chụp theo booking',
      );
    }

    const gifUrl = await this.storageService.uploadFile(
      folderPrefix,
      file.buffer,
      this.extractExt(file.originalname),
    );

    return this.gifsService.create({
      gif_type: dto.gifType || GifType.STANDARD,
      image_url: gifUrl,
    });
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết 1 file GIF' })
  findOne(@Param('id') id: string) {
    return this.gifsService.findOne(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa record GIF' })
  remove(@Param('id') id: string) {
    return this.gifsService.remove(id);
  }

  private extractExt(filename: string): string {
    const parts = filename.split('.');
    return parts.length > 1 ? parts.pop()! : 'gif';
  }
}
