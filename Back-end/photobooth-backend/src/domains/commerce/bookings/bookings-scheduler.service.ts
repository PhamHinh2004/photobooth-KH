import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, IsNull, LessThan, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Booking, BookingStatus } from './entities/booking.entity';
import { Payment, PaymentStatus } from '../../payments/entities/payment.entity';
import { getBookingCaptureEarlyMinutes } from './booking-capture-window.util';

@Injectable()
export class BookingsSchedulerService {
  private readonly logger = new Logger(BookingsSchedulerService.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly eventEmitter: EventEmitter2,
    @Optional()
    private readonly configService?: ConfigService,
  ) {}

  /**
   * Quét mỗi phút: Tự động chuyển các đơn PENDING_PAYMENT quá 15 phút sang EXPIRED
   * Giải phóng khung giờ blocked_start_at / blocked_end_at cho khách hàng khác đặt
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleExpiredBookings() {
    try {
      const now = new Date();
      const expiredBookings = await this.bookingRepo.find({
        where: {
          status: BookingStatus.PENDING_PAYMENT,
          expires_at: LessThan(now),
        },
        relations: { payment: true },
      });

      if (expiredBookings.length === 0) return;

      this.logger.log(`Phát hiện ${expiredBookings.length} đơn giữ chỗ quá 15 phút. Tiến hành giải phóng slot...`);

      const changedDates = new Set<string>();
      const toVNDate = (d: Date) => {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(new Date(d));
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const day = parts.find((p) => p.type === 'day')?.value;
        return `${y}-${m}-${day}`;
      };

      for (const booking of expiredBookings) {
        booking.status = BookingStatus.EXPIRED;
        if (booking.payment && booking.payment.status === PaymentStatus.PENDING) {
          booking.payment.status = PaymentStatus.CANCELLED;
          await this.paymentRepo.save(booking.payment);
        }
        await this.bookingRepo.save(booking);

        changedDates.add(toVNDate(booking.blocked_start_at));
        changedDates.add(toVNDate(booking.blocked_end_at));

        this.eventEmitter.emit('booking.expired', {
          booking_id: booking.id,
          account_id: booking.account_id,
          event_type: booking.event_type,
        });
      }

      if (changedDates.size > 0) {
        this.eventEmitter.emit('booking.slots_changed', {
          dates: Array.from(changedDates),
        });
      }
    } catch (err: any) {
      this.logger.error(`Lỗi khi dọn dẹp đơn giữ chỗ hết hạn: ${err.message}`, err.stack);
    }
  }

  /**
   * Chạy vào lúc 08:00 sáng mỗi ngày: Gửi thông báo nhắc lịch cho các sự kiện ngày mai
   */
  @Cron('0 8 * * *')
  async handleDailyReminders() {
    try {
      const now = new Date();
      const tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
      const tomorrowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59);

      const upcomingBookings = await this.bookingRepo.find({
        where: {
          status: BookingStatus.CONFIRMED,
          start_at: Between(tomorrowStart, tomorrowEnd),
        },
        relations: { account: true },
      });

      if (upcomingBookings.length === 0) return;

      this.logger.log(`Gửi nhắc lịch cho ${upcomingBookings.length} sự kiện Photobooth diễn ra ngày mai`);

      for (const booking of upcomingBookings) {
        this.eventEmitter.emit('booking.reminder_24h', { booking });
      }
    } catch (err: any) {
      this.logger.error(`Lỗi khi gửi reminder 24h: ${err.message}`, err.stack);
    }
  }

  /**
   * Quét mỗi phút: Thông báo cho Admin trước giờ chụp 15 phút (chỉ gửi 1 lần cho mỗi booking)
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleUpcomingBoothReminders() {
    try {
      const now = new Date();
      const earlyMinutes = getBookingCaptureEarlyMinutes(
        this.configService?.get('BOOKING_CAPTURE_EARLY_MINUTES'),
      );
      const windowEnd = new Date(now.getTime() + earlyMinutes * 60 * 1000);

      const candidates = await this.bookingRepo.find({
        where: {
          status: In([BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS]),
          admin_prestart_notified_at: IsNull(),
          start_at: LessThanOrEqual(windowEnd),
          end_at: MoreThan(now),
        },
        relations: { booking_frames: true },
      });

      if (candidates.length === 0) return;

      for (const booking of candidates) {
        const claim = await this.bookingRepo
          .createQueryBuilder()
          .update(Booking)
          .set({ admin_prestart_notified_at: now })
          .where('id = :id AND admin_prestart_notified_at IS NULL', { id: booking.id })
          .execute();

        if (!claim.affected) continue;

        const minutesUntilStart = Math.max(
          0,
          Math.ceil((new Date(booking.start_at).getTime() - now.getTime()) / 60000),
        );
        const framesCount = booking.booking_frames?.length || 0;
        const code = `#${booking.id.slice(0, 8).toUpperCase()}`;
        const timeText = new Intl.DateTimeFormat('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(booking.start_at));

        const alertMessage =
          minutesUntilStart > 0
            ? `Đơn ${code} (${booking.event_type} - ${booking.contact_name}) sắp bắt đầu lúc ${timeText} (còn ${minutesUntilStart} phút). Quyền mở Booth chụp đã sẵn sàng${framesCount === 0 ? ' (lưu ý: chưa gắn frame!)' : ''}.`
            : `Đơn ${code} (${booking.event_type} - ${booking.contact_name}) đã đến giờ chụp (${timeText}). Quyền mở Booth chụp đang hoạt động${framesCount === 0 ? ' (lưu ý: chưa gắn frame!)' : ''}.`;

        this.eventEmitter.emit('booking.admin_prestart_reminder', {
          booking,
          minutesUntilStart,
          framesCount,
          message: alertMessage,
        });

        this.eventEmitter.emit('admin.booking_alert', {
          type: 'BOOKING_PRESTART_REMINDER',
          booking_id: booking.id,
          event_type: booking.event_type,
          contact_name: booking.contact_name,
          start_at: booking.start_at,
          end_at: booking.end_at,
          frames_count: framesCount,
          message: alertMessage,
        });
      }

      this.logger.log(`Đã gửi thông báo nhắc trước ${earlyMinutes}p cho ${candidates.length} booking sắp diễn ra.`);
    } catch (err: any) {
      this.logger.error(`Lỗi khi quét nhắc booking trước 15 phút: ${err.message}`, err.stack);
    }
  }
}
