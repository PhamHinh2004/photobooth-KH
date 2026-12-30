jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_MINUTE: '* * * * *' },
}));

jest.mock('@nestjs/event-emitter', () => ({
  OnEvent: () => () => undefined,
  EventEmitter2: class EventEmitter2 {
    emit = jest.fn();
  },
}));

import { BookingsSchedulerService } from './bookings-scheduler.service';
import { BookingStatus } from './entities/booking.entity';

describe('BookingsSchedulerService - Pre-start 15-minute Admin Reminder', () => {
  it('notifies admin once when booking is within 15 minutes of start_at and prevents duplicate alerts', async () => {
    const now = Date.now();
    const booking = {
      id: '11111111-1111-4111-8111-111111111111',
      account_id: '22222222-2222-4222-8222-222222222222',
      event_type: 'Tiệc Cưới',
      contact_name: 'Minh Hoàng',
      status: BookingStatus.CONFIRMED,
      start_at: new Date(now + 12 * 60 * 1000),
      end_at: new Date(now + 132 * 60 * 1000),
      admin_prestart_notified_at: null as Date | null,
      booking_frames: [{ id: 'bf-1' }],
    };

    const bookingRepo = {
      find: jest.fn(async () => (booking.admin_prestart_notified_at ? [] : [booking])),
      createQueryBuilder: jest.fn(() => {
        const qb: any = {
          update: () => qb,
          set: () => qb,
          where: () => qb,
          execute: jest.fn(async () => {
            if (booking.admin_prestart_notified_at !== null) {
              return { affected: 0 };
            }
            booking.admin_prestart_notified_at = new Date();
            return { affected: 1 };
          }),
        };
        return qb;
      }),
    };

    const eventEmitter = { emit: jest.fn() };
    const configService = { get: jest.fn(() => 15) };

    const scheduler = new BookingsSchedulerService(
      bookingRepo as any,
      {} as any,
      eventEmitter as any,
      configService as any,
    );

    await scheduler.handleUpcomingBoothReminders();

    expect(booking.admin_prestart_notified_at).toBeInstanceOf(Date);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'booking.admin_prestart_reminder',
      expect.objectContaining({
        booking: expect.objectContaining({ id: booking.id }),
        framesCount: 1,
      }),
    );
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'admin.booking_alert',
      expect.objectContaining({
        type: 'BOOKING_PRESTART_REMINDER',
        booking_id: booking.id,
      }),
    );

    // Chạy cron lần thứ 2 -> không gửi lại thông báo
    eventEmitter.emit.mockClear();
    await scheduler.handleUpcomingBoothReminders();
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });
});
