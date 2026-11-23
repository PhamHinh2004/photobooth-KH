import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThan, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Booking, BookingStatus } from './entities/booking.entity';
import { Payment, PaymentStatus } from './entities/payment.entity';

@Injectable()
export class BookingsSchedulerService {
  private readonly logger = new Logger(BookingsSchedulerService.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly eventEmitter: EventEmitter2,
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
      this.logger.error(`Lỗi khi gửi nhắc lịch 24h: ${err.message}`, err.stack);
    }
  }
}
