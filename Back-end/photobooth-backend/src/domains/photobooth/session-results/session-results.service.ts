import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SessionResult, SessionResultStatus } from './entities/session-result.entity';
import { CreateSessionResultDto } from './dto/create-session-result.dto';
import { Booking, BookingStatus } from '../../commerce/bookings/entities/booking.entity';
import { Photo } from '../photos/entities/photo.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Role } from '../../../core/enums/role.enum';
import {
  evaluateBookingCaptureWindow,
  getBookingCaptureEarlyMinutes,
  getBookingCaptureGraceMinutes,
} from '../../commerce/bookings/booking-capture-window.util';

@Injectable()
export class SessionResultsService {
  constructor(
    @InjectRepository(SessionResult)
    private readonly sessionResultRepository: Repository<SessionResult>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    @InjectRepository(Photo)
    private readonly photoRepository: Repository<Photo>,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  async create(dto: CreateSessionResultDto, currentUser?: Account | null): Promise<SessionResult> {
    let targetAccountId = dto.accountId;
    let targetBookingId: string | null = null;

    if (dto.bookingId) {
      if (!currentUser) {
        throw new UnauthorizedException('Cần đăng nhập tài khoản Admin để lưu phiên chụp cho booking');
      }
      if (currentUser.role !== Role.ADMIN) {
        throw new ForbiddenException('Chỉ Admin mới có quyền lưu phiên chụp cho booking');
      }

      const booking = await this.bookingRepository.findOne({ where: { id: dto.bookingId } });
      if (!booking) {
        throw new NotFoundException('Không tìm thấy đơn đặt lịch');
      }
      if (
        booking.status !== BookingStatus.CONFIRMED &&
        booking.status !== BookingStatus.IN_PROGRESS
      ) {
        throw new BadRequestException(
          `Đơn đặt lịch đang ở trạng thái "${booking.status}", không thể tạo phiên chụp`,
        );
      }

      const earlyMinutes = getBookingCaptureEarlyMinutes(
        this.configService?.get('BOOKING_CAPTURE_EARLY_MINUTES'),
      );
      const graceMinutes = getBookingCaptureGraceMinutes(
        this.configService?.get('BOOKING_CAPTURE_GRACE_MINUTES'),
      );
      const captureWindow = evaluateBookingCaptureWindow(
        booking,
        new Date(),
        earlyMinutes,
        graceMinutes,
      );
      if (!captureWindow.isWithinWindow) {
        throw new BadRequestException(
          captureWindow.reason || 'Chưa đến khung giờ chụp của đơn đặt lịch này',
        );
      }

      if (dto.photoId) {
        const photo = await this.photoRepository.findOne({ where: { id: dto.photoId } });
        if (!photo) {
          throw new NotFoundException('Không tìm thấy ảnh đã lưu');
        }
        if (photo.booking_id && photo.booking_id !== booking.id) {
          throw new BadRequestException('Ảnh này không thuộc đơn đặt lịch hiện tại');
        }
      }

      targetAccountId = booking.account_id;
      targetBookingId = booking.id;
    } else if (!targetAccountId) {
      throw new BadRequestException('accountId là bắt buộc khi không chụp theo booking');
    }

    const sessionResult = this.sessionResultRepository.create({
      account_id: targetAccountId,
      booking_id: targetBookingId,
      session_type: dto.sessionType,
      photo_id: dto.photoId,
      recording_id: dto.recordingId,
      gif_id: dto.gifId,
      status: SessionResultStatus.READY,
    });
    return this.sessionResultRepository.save(sessionResult);
  }

  async findByBooking(bookingId: string, currentUser: { id?: string; role?: Role }): Promise<SessionResult[]> {
    const booking = await this.bookingRepository.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy đơn đặt lịch');
    }
    if (currentUser.role !== Role.ADMIN && booking.account_id !== currentUser.id) {
      throw new ForbiddenException('Bạn không có quyền xem các phiên chụp của đơn đặt lịch này');
    }

    return this.sessionResultRepository.find({
      where: { booking_id: bookingId },
      relations: { photo: { frame: true }, recording: true, gif: true },
      order: { created_at: 'DESC' },
    });
  }

  async findOne(id: string): Promise<SessionResult> {
    const sessionResult = await this.sessionResultRepository.findOne({
      where: { id },
      relations: { photo: true, recording: true, gif: true, account: true },
    });
    if (!sessionResult) {
      throw new NotFoundException(`SessionResult with ID ${id} not found`);
    }
    return sessionResult;
  }

  async findByAccount(accountId: string): Promise<SessionResult[]> {
    return this.sessionResultRepository.find({
      where: { account_id: accountId },
      relations: { photo: true, recording: true, gif: true },
      order: { created_at: 'DESC' },
    });
  }

  async remove(id: string): Promise<void> {
    const sessionResult = await this.findOne(id);
    await this.sessionResultRepository.remove(sessionResult);
  }
}
