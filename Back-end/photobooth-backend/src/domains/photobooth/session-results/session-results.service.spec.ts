import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { SessionResultsService } from './session-results.service';
import { SessionType } from './entities/session-result.entity';
import { BookingStatus } from '../../commerce/bookings/entities/booking.entity';
import { Role } from '../../../core/enums/role.enum';

describe('SessionResultsService - Booking Capture Sessions', () => {
  const bookingId = '11111111-1111-4111-8111-111111111111';
  const otherBookingId = '99999999-9999-4999-8999-999999999999';
  const customerId = '22222222-2222-4222-8222-222222222222';
  const otherCustomerId = '44444444-4444-4444-8444-444444444444';
  const adminId = '33333333-3333-4333-8333-333333333333';
  const photoId = '55555555-5555-4555-8555-555555555555';

  const setup = (photoBookingId: string | null = bookingId) => {
    const sessionResultRepository = {
      create: jest.fn((data: any) => ({ id: 'sr-1', ...data })),
      save: jest.fn(async (data: any) => data),
      find: jest.fn(async () => [{ id: 'sr-1', booking_id: bookingId }]),
    };

    const bookingRepository = {
      findOne: jest.fn(async () => ({
        id: bookingId,
        account_id: customerId,
        status: BookingStatus.IN_PROGRESS,
        start_at: new Date(Date.now() - 10 * 60 * 1000),
        end_at: new Date(Date.now() + 110 * 60 * 1000),
      })),
    };

    const photoRepository = {
      findOne: jest.fn(async () => ({
        id: photoId,
        booking_id: photoBookingId,
      })),
    };

    const service = new SessionResultsService(
      sessionResultRepository as any,
      bookingRepository as any,
      photoRepository as any,
    );

    return { service, sessionResultRepository, bookingRepository, photoRepository };
  };

  it('requires admin role when creating a session result for a booking', async () => {
    const { service } = setup();

    await expect(
      service.create({ bookingId, sessionType: SessionType.SINGLE, photoId }, null),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      service.create(
        { bookingId, sessionType: SessionType.SINGLE, photoId },
        { id: customerId, role: Role.CUSTOMER } as any,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects photo that belongs to a different booking and creates booking session under customer account', async () => {
    const mismatched = setup(otherBookingId);
    await expect(
      mismatched.service.create(
        { bookingId, sessionType: SessionType.SINGLE, photoId },
        { id: adminId, role: Role.ADMIN } as any,
      ),
    ).rejects.toThrow(BadRequestException);

    const { service, sessionResultRepository } = setup(bookingId);
    const created = await service.create(
      { bookingId, sessionType: SessionType.SINGLE, photoId },
      { id: adminId, role: Role.ADMIN } as any,
    );

    expect(sessionResultRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        account_id: customerId,
        booking_id: bookingId,
        photo_id: photoId,
      }),
    );
    expect(created.booking_id).toBe(bookingId);
  });

  it('allows admin and booking owner to read booking sessions, blocks other users', async () => {
    const { service } = setup();

    await expect(
      service.findByBooking(bookingId, { id: otherCustomerId, role: Role.CUSTOMER }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.findByBooking(bookingId, { id: customerId, role: Role.CUSTOMER }),
    ).resolves.toHaveLength(1);

    await expect(
      service.findByBooking(bookingId, { id: adminId, role: Role.ADMIN }),
    ).resolves.toHaveLength(1);
  });

  it('rejects creating session result when booking is outside 15-minute capture window', async () => {
    const { service, bookingRepository } = setup(bookingId);
    bookingRepository.findOne.mockResolvedValueOnce({
      id: bookingId,
      account_id: customerId,
      status: BookingStatus.CONFIRMED,
      start_at: new Date(Date.now() + 60 * 60 * 1000),
      end_at: new Date(Date.now() + 180 * 60 * 1000),
    });

    await expect(
      service.create(
        { bookingId, sessionType: SessionType.SINGLE, photoId },
        { id: adminId, role: Role.ADMIN } as any,
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
