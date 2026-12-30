import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Account } from '../../identity/accounts/entities/account.entity';
import { Role } from '../../../core/enums/role.enum';
import { NotificationsService } from '../../engagement/notifications/notifications.service';
import { NotificationType } from '../../engagement/notifications/entities/notification.entity';
import { Booking } from './entities/booking.entity';
import { Refund } from '../../payments/entities/refund.entity';

@Injectable()
export class BookingsListener {
  private readonly logger = new Logger(BookingsListener.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Account)
    private readonly accountRepo: Repository<Account>,
  ) {}

  /**
   * Xử lý khi thanh toán ZaloPay / VietQR thành công và đơn chuyển sang CONFIRMED
   */
  @OnEvent('booking.confirmed')
  async handleBookingConfirmed(payload: { booking: Booking; payment: any }) {
    try {
      const { booking, payment } = payload;

      // 1. Gửi thông báo cho khách hàng
      await this.notificationsService.create({
        recipient_account_id: booking.account_id,
        actor_account_id: null,
        type: NotificationType.BOOKING_CONFIRMED,
        title: 'Đặt lịch Photobooth thành công!',
        message: `Đơn đặt lịch chụp [${booking.event_type}] vào ngày ${new Date(booking.start_at).toLocaleDateString('vi-VN')} đã được thanh toán qua SePay / VietQR và xác nhận thành công.`,
        entity_type: 'booking',
        entity_id: booking.id,
        action_url: `/bookings/${booking.id}`,
      });

      // 2. Gửi thông báo cho toàn bộ Admin
      const admins = await this.accountRepo.find({
        where: [{ role: Role.ADMIN }],
      });

      for (const admin of admins) {
        if (!admin.id) continue;
        await this.notificationsService.create({
          recipient_account_id: admin.id,
          actor_account_id: booking.account_id,
          type: NotificationType.BOOKING_CONFIRMED,
          title: `Đơn chụp mới: ${booking.event_type}`,
          message: `Khách hàng ${booking.contact_name} (${booking.phone}) vừa thanh toán ${Number(payment?.amount ?? booking.total).toLocaleString('vi-VN')}đ qua SePay / VietQR cho sự kiện tại ${booking.address}.`,
          entity_type: 'booking',
          entity_id: booking.id,
          action_url: `/admin/bookings/${booking.id}`,
        });
      }

      this.logger.log(`Đã phát thông báo booking.confirmed cho đơn ID ${booking.id}`);
    } catch (err: any) {
      this.logger.error(`Lỗi khi tạo notification booking.confirmed: ${err.message}`, err.stack);
    }
  }

  /**
   * Xử lý khi đơn bị hủy
   */
  @OnEvent('booking.cancelled')
  async handleBookingCancelled(payload: { booking: Booking; refundPercent: number; reason: string }) {
    try {
      const { booking, refundPercent, reason } = payload;

      await this.notificationsService.create({
        recipient_account_id: booking.account_id,
        actor_account_id: null,
        type: NotificationType.BOOKING_CANCELLED,
        title: 'Đơn đặt lịch chụp Photobooth đã hủy',
        message: `Lịch chụp [${booking.event_type}] đã bị hủy. ${refundPercent > 0 ? `Yêu cầu hoàn trả ${refundPercent}% số tiền đã được tạo và chuyển cho quản trị viên xử lý.` : ''}`,
        entity_type: 'booking',
        entity_id: booking.id,
        action_url: `/bookings/${booking.id}`,
      });

      const admins = await this.accountRepo.find({
        where: [{ role: Role.ADMIN }],
      });

      for (const admin of admins) {
        if (!admin.id) continue;
        await this.notificationsService.create({
          recipient_account_id: admin.id,
          actor_account_id: booking.account_id,
          type: NotificationType.BOOKING_CANCELLED,
          title: `Đơn đặt lịch bị hủy: ${booking.event_type}`,
          message: `Lý do: ${reason}. Điều kiện hoàn tiền: ${refundPercent}%.`,
          entity_type: 'booking',
          entity_id: booking.id,
          action_url: `/admin/bookings/${booking.id}`,
        });
      }
    } catch (err: any) {
      this.logger.error(`Lỗi khi tạo notification booking.cancelled: ${err.message}`, err.stack);
    }
  }

  /**
   * Xử lý khi hết hạn giữ chỗ (15 phút)
   */
  @OnEvent('booking.expired')
  async handleBookingExpired(payload: { booking_id: string; account_id: string; event_type: string }) {
    try {
      await this.notificationsService.create({
        recipient_account_id: payload.account_id,
        actor_account_id: null,
        type: NotificationType.BOOKING_EXPIRED,
        title: 'Đơn giữ chỗ chụp Photobooth đã hết hạn',
        message: `Đơn giữ chỗ [${payload.event_type}] đã quá 15 phút mà chưa thanh toán. Khung giờ đã được giải phóng để bạn hoặc khách khác có thể đặt lại.`,
        entity_type: 'booking',
        entity_id: payload.booking_id,
        action_url: `/bookings/${payload.booking_id}`,
      });
    } catch (err: any) {
      this.logger.error(`Lỗi khi tạo notification booking.expired: ${err.message}`, err.stack);
    }
  }

  /**
   * Xử lý khi Admin hoàn tiền thành công
   */
  @OnEvent('booking.refunded')
  async handleBookingRefunded(payload: { booking: Booking; refund: Refund }) {
    try {
      const { booking, refund } = payload;
      await this.notificationsService.create({
        recipient_account_id: booking.account_id,
        actor_account_id: null,
        type: NotificationType.BOOKING_REFUNDED,
        title: 'Hoàn tiền thành công',
        message: `Yêu cầu hoàn trả ${Number(refund.amount).toLocaleString('vi-VN')}đ cho đơn [${booking.event_type}] đã được quản trị viên xử lý hoàn tất.`,
        entity_type: 'booking',
        entity_id: booking.id,
        action_url: `/bookings/${booking.id}`,
      });
    } catch (err: any) {
      this.logger.error(`Lỗi khi tạo notification booking.refunded: ${err.message}`, err.stack);
    }
  }

  /**
   * Xử lý nhắc lịch 24h
   */
  @OnEvent('booking.reminder_24h')
  async handleBookingReminder(payload: { booking: Booking }) {
    try {
      const { booking } = payload;
      await this.notificationsService.create({
        recipient_account_id: booking.account_id,
        actor_account_id: null,
        type: NotificationType.SYSTEM_ANNOUNCEMENT,
        title: 'Nhắc lịch sự kiện chụp Photobooth vào ngày mai',
        message: `Buổi chụp Photobooth [${booking.event_type}] của bạn sẽ diễn ra lúc ${new Date(booking.start_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} tại ${booking.address}. Đội ngũ chúng tôi sẽ có mặt trước 30 phút để lắp đặt thiết bị.`,
        entity_type: 'booking',
        entity_id: booking.id,
        action_url: `/bookings/${booking.id}`,
      });
    } catch (err: any) {
      this.logger.error(`Lỗi khi gửi reminder 24h: ${err.message}`, err.stack);
    }
  }

  /**
   * Xử lý thông báo nhắc Admin trước giờ chụp booking 15 phút
   */
  @OnEvent('booking.admin_prestart_reminder')
  async handleAdminPrestartReminder(payload: {
    booking: Booking;
    minutesUntilStart?: number;
    framesCount?: number;
    message?: string;
  }) {
    try {
      const { booking, message } = payload;
      if (!booking?.id) return;

      const admins = await this.accountRepo.find({
        where: [{ role: Role.ADMIN }],
      });

      const code = `#${booking.id.slice(0, 8).toUpperCase()}`;
      for (const admin of admins) {
        if (!admin.id) continue;
        await this.notificationsService.create({
          recipient_account_id: admin.id,
          actor_account_id: booking.account_id || null,
          type: NotificationType.BOOKING_PRESTART_REMINDER,
          title: `⏰ Sắp tới giờ chụp đơn ${code}: ${booking.event_type}`,
          message:
            message ||
            `Đơn ${code} (${booking.contact_name}) sắp đến giờ chụp. Đã mở quyền chụp Booth cho Admin.`,
          entity_type: 'booking',
          entity_id: booking.id,
          action_url: '/admin/bookings',
        });
      }
    } catch (err: any) {
      this.logger.error(
        `Lỗi khi tạo notification booking.admin_prestart_reminder: ${err.message}`,
        err.stack,
      );
    }
  }
}
