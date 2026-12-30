import { BadRequestException, NotFoundException } from '@nestjs/common';

jest.mock('@nestjs/event-emitter', () => ({
  OnEvent: () => () => undefined,
  EventEmitter2: class EventEmitter2 {
    emit = jest.fn();
  },
}));

import { BookingsService } from './bookings.service';
import { Booking, BookingStatus } from './entities/booking.entity';
import { BookingFrame } from './entities/booking-frame.entity';
import { Frame } from '../../photobooth/frames/entities/frame.entity';
import { Role } from '../../../core/enums/role.enum';

describe('BookingsService - Admin Booking Frames & Booth Capture', () => {
  const bookingId = '11111111-1111-4111-8111-111111111111';
  const customerId = '22222222-2222-4222-8222-222222222222';
  const adminAccount = { id: '33333333-3333-4333-8333-333333333333', role: Role.ADMIN } as any;
  const frameAId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const frameBId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const missingFrameId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

  const buildService = (initialBookingStatus = BookingStatus.CONFIRMED) => {
    const bookingStore = new Map<string, Booking>();
    const bookingFrameStore = new Map<string, BookingFrame>();
    const frameStore = new Map<string, Frame>();

    const now = Date.now();
    bookingStore.set(bookingId, {
      id: bookingId,
      account_id: customerId,
      event_type: 'Tiệc Cưới',
      status: initialBookingStatus,
      total: 4800000,
      start_at: new Date(now + 10 * 60 * 1000),
      end_at: new Date(now + 130 * 60 * 1000),
      blocked_start_at: new Date(now - 80 * 60 * 1000),
      blocked_end_at: new Date(now + 160 * 60 * 1000),
      booking_frames: [],
    } as any);

    frameStore.set(frameAId, {
      id: frameAId,
      name: 'Wedding VIP Custom',
      is_active: false,
      is_booking_only: true,
      required_tier: 'pro',
    } as any);

    frameStore.set(frameBId, {
      id: frameBId,
      name: 'Classic Strip 1x4',
      is_active: true,
      is_booking_only: false,
      required_tier: 'free',
    } as any);

    const syncBookingFrames = (bId: string) =>
      Array.from(bookingFrameStore.values())
        .filter((bf) => bf.booking_id === bId)
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((bf) => ({
          ...bf,
          approved_frame: bf.approved_frame_id ? frameStore.get(bf.approved_frame_id) ?? null : null,
        }));

    const bookingRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        const found = bookingStore.get(where.id);
        if (!found) return null;
        return {
          ...found,
          booking_frames: syncBookingFrames(found.id),
        };
      }),
      save: jest.fn(async (b: Booking) => {
        bookingStore.set(b.id, { ...b });
        return b;
      }),
    };

    const bookingFrameRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        const list = Array.isArray(where) ? where : [where];
        for (const item of bookingFrameStore.values()) {
          for (const cond of list) {
            const matchBooking = !cond.booking_id || item.booking_id === cond.booking_id;
            const matchFrame =
              !cond.approved_frame_id || item.approved_frame_id === cond.approved_frame_id;
            const matchId = !cond.id || item.id === cond.id;
            if (matchBooking && matchFrame && matchId) return item;
          }
        }
        return null;
      }),
      find: jest.fn(async ({ where, order, take }: any) => {
        let rows = Array.from(bookingFrameStore.values()).filter(
          (bf) => !where?.booking_id || bf.booking_id === where.booking_id,
        );
        if (order?.sort_order === 'DESC') {
          rows = rows.sort((a, b) => (b.sort_order ?? 0) - (a.sort_order ?? 0));
        }
        return take ? rows.slice(0, take) : rows;
      }),
      create: jest.fn((data: any) => ({
        id: `bf-${Math.random().toString(36).slice(2, 10)}`,
        created_at: new Date(),
        ...data,
      })),
      save: jest.fn(async (row: BookingFrame | BookingFrame[]) => {
        const arr = Array.isArray(row) ? row : [row];
        for (const item of arr) {
          bookingFrameStore.set(item.id, { ...item });
        }
        return row;
      }),
      remove: jest.fn(async (row: BookingFrame) => {
        bookingFrameStore.delete(row.id);
      }),
    };

    const frameRepo = {
      findOne: jest.fn(async ({ where }: any) => frameStore.get(where.id) ?? null),
    };

    const sessionRows: any[] = [
      {
        id: 'sr-1',
        booking_id: bookingId,
        photo: { id: 'p-1', processed_file_url: 'https://r2.example.com/1.png' },
        recording: { id: 'r-1', file_url: 'https://r2.example.com/1.webm' },
        gif: null,
        created_at: new Date('2026-12-01T10:00:00Z'),
      },
    ];

    const sessionResultRepo = {
      count: jest.fn(async ({ where }: any) =>
        sessionRows.filter((s) => s.booking_id === where.booking_id).length,
      ),
      findOne: jest.fn(async ({ where }: any) =>
        sessionRows.find((s) => s.booking_id === where.booking_id) ?? null,
      ),
      find: jest.fn(async ({ where }: any) =>
        sessionRows.filter((s) => s.booking_id === where.booking_id),
      ),
    };

    const dataSource = {
      transaction: jest.fn(async (cb: (manager: any) => Promise<any>) => {
        const manager = {
          findOne: jest.fn(async (_entity: any, opts: any) =>
            bookingStore.get(opts.where.id) ?? null,
          ),
          findBy: jest.fn(async (_entity: any, where: any) => {
            const ids: string[] = where?.id?.value || [];
            return Array.from(frameStore.values()).filter((f) => ids.includes(f.id));
          }),
          delete: jest.fn(async (_entity: any, where: any) => {
            for (const [k, v] of bookingFrameStore.entries()) {
              if (v.booking_id === where.booking_id) {
                bookingFrameStore.delete(k);
              }
            }
          }),
          create: jest.fn((_entity: any, data: any) => bookingFrameRepo.create(data)),
          save: jest.fn(async (_entity: any, rows: any) => bookingFrameRepo.save(rows)),
        };
        return cb(manager);
      }),
    };

    const eventEmitter = { emit: jest.fn() };

    const service = new BookingsService(
      bookingRepo as any,
      bookingFrameRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      frameRepo as any,
      {} as any,
      sessionResultRepo as any,
      {} as any,
      {} as any,
      eventEmitter as any,
      dataSource as any,
      {} as any,
      {} as any,
      { find: jest.fn(async () => []) } as any,
    );

    return { service, bookingStore, bookingFrameStore, frameStore, dataSource, eventEmitter };
  };

  it('assigns both public and private booking-only frames in order without altering booking total', async () => {
    const { service, bookingStore } = buildService(BookingStatus.CONFIRMED);

    const updated = await service.setBookingFramesByAdmin(bookingId, adminAccount, {
      frame_ids: [frameAId, frameBId],
    });

    expect(updated.booking_frames).toHaveLength(2);
    expect(updated.booking_frames[0].approved_frame_id).toBe(frameAId);
    expect(updated.booking_frames[0].sort_order).toBe(0);
    expect(updated.booking_frames[1].approved_frame_id).toBe(frameBId);
    expect(updated.booking_frames[1].sort_order).toBe(1);
    expect(bookingStore.get(bookingId)?.total).toBe(4800000);
  });

  it('rejects assigning frames when booking is cancelled or contains unknown frame id', async () => {
    const cancelledSetup = buildService(BookingStatus.CANCELLED);
    await expect(
      cancelledSetup.service.setBookingFramesByAdmin(bookingId, adminAccount, {
        frame_ids: [frameAId],
      }),
    ).rejects.toThrow(BadRequestException);

    const activeSetup = buildService(BookingStatus.CONFIRMED);
    activeSetup.dataSource.transaction = jest.fn(async (cb: any) =>
      cb({
        findOne: async () => activeSetup.bookingStore.get(bookingId),
        findBy: async () => [activeSetup.frameStore.get(frameAId)],
      }),
    );

    await expect(
      activeSetup.service.setBookingFramesByAdmin(bookingId, adminAccount, {
        frame_ids: [frameAId, missingFrameId],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('supports adding and removing single booking frames without duplicates', async () => {
    const { service } = buildService(BookingStatus.CONFIRMED);

    await service.addBookingFrameByAdmin(bookingId, adminAccount, { frame_id: frameAId });
    await service.addBookingFrameByAdmin(bookingId, adminAccount, { frame_id: frameAId });
    const afterTwo = await service.addBookingFrameByAdmin(bookingId, adminAccount, {
      frame_id: frameBId,
    });

    expect(afterTwo.booking_frames).toHaveLength(2);

    const afterRemove = await service.removeBookingFrameByAdmin(bookingId, frameAId, adminAccount);
    expect(afterRemove.booking_frames).toHaveLength(1);
    expect(afterRemove.booking_frames[0].approved_frame_id).toBe(frameBId);

    await expect(
      service.removeBookingFrameByAdmin(bookingId, frameAId, adminAccount),
    ).rejects.toThrow(NotFoundException);
  });

  it('blocks starting booth when no frames attached or booking is unpaid, and transitions CONFIRMED -> IN_PROGRESS when ready', async () => {
    const unpaid = buildService(BookingStatus.PENDING_PAYMENT);
    const unpaidBooth = await unpaid.service.getBookingBooth(bookingId, adminAccount);
    expect(unpaidBooth.can_capture).toBe(false);

    const confirmedNoFrame = buildService(BookingStatus.CONFIRMED);
    await expect(
      confirmedNoFrame.service.startBookingBooth(bookingId, adminAccount),
    ).rejects.toThrow(BadRequestException);

    await confirmedNoFrame.service.setBookingFramesByAdmin(bookingId, adminAccount, {
      frame_ids: [frameAId],
    });
    const startedBooth = await confirmedNoFrame.service.startBookingBooth(bookingId, adminAccount);

    expect(startedBooth.can_capture).toBe(true);
    expect(startedBooth.booking.status).toBe(BookingStatus.IN_PROGRESS);
    expect(startedBooth.frames.map((f) => f.id)).toEqual([frameAId]);
    expect(startedBooth.stats.total_sessions).toBe(1);
  });

  it('returns booking session summary for admin', async () => {
    const { service } = buildService(BookingStatus.IN_PROGRESS);
    const res = await service.getBookingSessionsForAdmin(bookingId);

    expect(res.booking_id).toBe(bookingId);
    expect(res.summary).toEqual({
      total_sessions: 1,
      total_photos: 1,
      total_recordings: 1,
      total_gifs: 0,
    });
  });

  it('emits booking.album_delivered when admin delivers album with captured sessions', async () => {
    const { service, eventEmitter } = buildService(BookingStatus.IN_PROGRESS);

    const updated = await service.updateStatusByAdmin(bookingId, adminAccount, {
      album_delivered: true,
      status: BookingStatus.COMPLETED,
    });

    expect(updated.album_delivered_at).toBeInstanceOf(Date);
    expect(updated.status).toBe(BookingStatus.COMPLETED);
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'booking.album_delivered',
      expect.objectContaining({
        bookingId,
        adminId: adminAccount.id,
      }),
    );
  });

  it('blocks opening or starting Booth when booking is more than 15 minutes before start_at or already ended', async () => {
    const setupTooEarly = buildService(BookingStatus.CONFIRMED);
    const futureBooking = setupTooEarly.bookingStore.get(bookingId)!;
    futureBooking.start_at = new Date(Date.now() + 45 * 60 * 1000);
    futureBooking.end_at = new Date(Date.now() + 165 * 60 * 1000);

    await setupTooEarly.service.setBookingFramesByAdmin(bookingId, adminAccount, {
      frame_ids: [frameAId],
    });

    const tooEarlyBooth = await setupTooEarly.service.getBookingBooth(bookingId, adminAccount);
    expect(tooEarlyBooth.can_capture).toBe(false);
    expect(tooEarlyBooth.capture_window?.is_before_window).toBe(true);
    expect(tooEarlyBooth.capture_blocked_reason).toContain('15 phút');

    await expect(
      setupTooEarly.service.startBookingBooth(bookingId, adminAccount),
    ).rejects.toThrow(BadRequestException);

    const setupExpiredWindow = buildService(BookingStatus.CONFIRMED);
    const pastBooking = setupExpiredWindow.bookingStore.get(bookingId)!;
    pastBooking.start_at = new Date(Date.now() - 180 * 60 * 1000);
    pastBooking.end_at = new Date(Date.now() - 30 * 60 * 1000);

    await setupExpiredWindow.service.setBookingFramesByAdmin(bookingId, adminAccount, {
      frame_ids: [frameAId],
    });
    const expiredBooth = await setupExpiredWindow.service.getBookingBooth(bookingId, adminAccount);
    expect(expiredBooth.can_capture).toBe(false);
    expect(expiredBooth.capture_window?.is_after_window).toBe(true);

    await expect(
      setupExpiredWindow.service.startBookingBooth(bookingId, adminAccount),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks delivering album or setting completed/in_progress before booking 15-minute window, while allowing delivery after event ends', async () => {
    const setupEarly = buildService(BookingStatus.CONFIRMED);
    const futureBooking = setupEarly.bookingStore.get(bookingId)!;
    futureBooking.start_at = new Date(Date.now() + 60 * 60 * 1000);
    futureBooking.end_at = new Date(Date.now() + 180 * 60 * 1000);

    await expect(
      setupEarly.service.updateStatusByAdmin(bookingId, adminAccount, {
        album_delivered: true,
        status: BookingStatus.COMPLETED,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      setupEarly.service.updateStatusByAdmin(bookingId, adminAccount, {
        status: BookingStatus.IN_PROGRESS,
      }),
    ).rejects.toThrow(BadRequestException);

    // Sau khi sự kiện kết thúc -> vẫn cho phép Admin bàn giao Album bình thường
    const setupAfterEvent = buildService(BookingStatus.IN_PROGRESS);
    const finishedBooking = setupAfterEvent.bookingStore.get(bookingId)!;
    finishedBooking.start_at = new Date(Date.now() - 180 * 60 * 1000);
    finishedBooking.end_at = new Date(Date.now() - 30 * 60 * 1000);

    const delivered = await setupAfterEvent.service.updateStatusByAdmin(bookingId, adminAccount, {
      album_delivered: true,
      status: BookingStatus.COMPLETED,
    });
    expect(delivered.album_delivered_at).toBeInstanceOf(Date);
    expect(delivered.status).toBe(BookingStatus.COMPLETED);
  });
});
