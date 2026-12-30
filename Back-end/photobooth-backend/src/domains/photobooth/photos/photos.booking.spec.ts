import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';

jest.mock('@nestjs/event-emitter', () => ({
  OnEvent: () => () => undefined,
  EventEmitter2: class EventEmitter2 {},
}));

import { PhotosController } from './photos.controller';
import { PhotosService } from './photos.service';
import { MediaType } from './entities/photo.entity';
import { BookingStatus } from '../../commerce/bookings/entities/booking.entity';
import { Role } from '../../../core/enums/role.enum';

describe('PhotosController - Booking Booth Capture', () => {
  const bookingId = '11111111-1111-4111-8111-111111111111';
  const customerId = '22222222-2222-4222-8222-222222222222';
  const adminId = '33333333-3333-4333-8333-333333333333';
  const frameId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  const makeFile = (name: string) =>
    ({
      originalname: name,
      buffer: Buffer.from('img-bytes'),
      size: 9,
    }) as any;

  const setup = () => {
    const storageService = {
      uploadFile: jest.fn(async (folder: string, _buf: Buffer, ext: string) =>
        `https://r2.example.com/${folder}/file.${ext}`,
      ),
    };
    const photosService = {
      validateBookingCapture: jest.fn(async () => ({
        id: bookingId,
        account_id: customerId,
        status: BookingStatus.IN_PROGRESS,
      })),
      create: jest.fn(async (data: any) => ({ id: 'photo-1', ...data })),
    };
    const framesService = {
      incrementUsageCount: jest.fn(async () => undefined),
    };
    const subscriptionsService = {
      assertCanUseFrame: jest.fn(async () => undefined),
    };

    const controller = new PhotosController(
      storageService as any,
      photosService as any,
      framesService as any,
      subscriptionsService as any,
    );

    return { controller, storageService, photosService, framesService, subscriptionsService };
  };

  it('rejects booking capture upload when unauthenticated or non-admin', async () => {
    const { controller } = setup();
    const files = {
      originalFile: [makeFile('orig.png')],
      processedFile: [makeFile('proc.png')],
    };

    await expect(
      controller.create({ bookingId, frameId, mediaType: MediaType.PHOTO }, files, null),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      controller.create(
        { bookingId, frameId, mediaType: MediaType.PHOTO },
        files,
        { id: customerId, role: Role.CUSTOMER } as any,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows admin booking capture, bypasses tier check, stores under booking folder and attributes customer account', async () => {
    const { controller, storageService, photosService, framesService, subscriptionsService } =
      setup();
    const files = {
      originalFile: [makeFile('orig.png')],
      processedFile: [makeFile('proc.png')],
    };

    const result = await controller.create(
      { bookingId, frameId, mediaType: MediaType.PHOTO },
      files,
      { id: adminId, role: Role.ADMIN } as any,
    );

    expect(photosService.validateBookingCapture).toHaveBeenCalledWith(bookingId, frameId);
    expect(subscriptionsService.assertCanUseFrame).not.toHaveBeenCalled();
    expect(storageService.uploadFile).toHaveBeenCalledWith(
      `bookings/${bookingId}/photos`,
      expect.any(Buffer),
      'png',
    );
    expect(photosService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        account_id: customerId,
        booking_id: bookingId,
        frame_id: frameId,
      }),
    );
    expect(framesService.incrementUsageCount).toHaveBeenCalledWith(frameId);
    expect(result.booking_id).toBe(bookingId);
  });

  it('keeps subscription tier check for normal solo capture without bookingId', async () => {
    const { controller, subscriptionsService, photosService } = setup();
    const files = {
      originalFile: [makeFile('orig.png')],
      processedFile: [makeFile('proc.png')],
    };

    await expect(
      controller.create({ mediaType: MediaType.PHOTO }, files, null),
    ).rejects.toThrow(BadRequestException);

    await controller.create(
      { accountId: customerId, frameId, mediaType: MediaType.PHOTO },
      files,
      null,
    );

    expect(subscriptionsService.assertCanUseFrame).toHaveBeenCalledWith(
      customerId,
      frameId,
      'lưu ảnh với mẫu frame này',
    );
    expect(photosService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        account_id: customerId,
        booking_id: null,
      }),
    );
  });

  it('rejects validateBookingCapture when booking has not reached 15 minutes before start_at', async () => {
    const photosService = new PhotosService(
      {} as any,
      {
        findOne: jest.fn(async () => ({
          id: bookingId,
          account_id: customerId,
          status: BookingStatus.CONFIRMED,
          start_at: new Date(Date.now() + 40 * 60 * 1000),
          end_at: new Date(Date.now() + 160 * 60 * 1000),
        })),
      } as any,
      { findOne: jest.fn(async () => ({ id: 'bf-1' })) } as any,
      { get: jest.fn(() => 15) } as any,
    );

    await expect(photosService.validateBookingCapture(bookingId, frameId)).rejects.toThrow(
      BadRequestException,
    );
  });
});
