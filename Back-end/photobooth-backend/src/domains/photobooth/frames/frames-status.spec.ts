import 'reflect-metadata';
// pnpm resolves @nestjs/event-emitter under .pnpm/..., bypassing Jest's transformIgnorePatterns;
// map it directly to the real underlying EventEmitter2 implementation from eventemitter2.
jest.mock('@nestjs/event-emitter', () => ({
  EventEmitter2: require('eventemitter2').EventEmitter2,
}));
import { ValidationPipe } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import sharp from 'sharp';
import { CreateFrameDto } from './dto/create-frame.dto';
import { UpdateFrameDto } from './dto/update-frame.dto';
import { AdminGetFramesQueryDto } from './dto/admin-get-frames-query.dto';
import { GetAccountsQueryDto } from '../../identity/accounts/dto/get-accounts-query.dto';
import { GetCustomersQueryDto } from '../../identity/customers/dto/get-customers-query.dto';
import { FramesController } from './frames.controller';
import { FrameAspectRatio, SessionTypeSupported } from './entities/frame.entity';

describe('Frame creation status & activation notifications', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: {
      enableImplicitConversion: true,
    },
  });

  const makePngWithSlotHole = async () => {
    const width = 221;
    const height = 959;
    const raw = Buffer.alloc(width * height * 4, 255);
    // Đục trong suốt tại ô duy nhất (20, 40, 180, 180)
    for (let y = 40; y < 220; y++) {
      for (let x = 20; x < 200; x++) {
        const idx = (y * width + x) * 4;
        raw[idx + 3] = 0;
      }
    }
    return sharp(raw, { raw: { width, height, channels: 4 } }).png().toBuffer();
  };

  it('keeps string "false" as false under enableImplicitConversion for CreateFrameDto, UpdateFrameDto, and AdminGetFramesQueryDto', async () => {
    const createdDto = (await pipe.transform(
      {
        name: 'Test Frame',
        aspect_ratio: FrameAspectRatio.STRIP_1X4,
        session_type_supported: SessionTypeSupported.BOTH,
        sort_order: '0',
        is_active: 'false',
        is_booking_only: 'false',
        layout_config: '{"canvas_width":221,"canvas_height":959,"slots":[]}',
      },
      { type: 'body', metatype: CreateFrameDto },
    )) as CreateFrameDto;

    expect(createdDto.is_active).toBe(false);
    expect(createdDto.is_booking_only).toBe(false);

    const omittedDto = (await pipe.transform(
      {
        name: 'Default Frame',
        layout_config: '{"canvas_width":221,"canvas_height":959,"slots":[]}',
      },
      { type: 'body', metatype: CreateFrameDto },
    )) as CreateFrameDto;

    expect(omittedDto.is_active).toBe(false);
    expect(omittedDto.is_booking_only).toBe(false);

    const updateDto = (await pipe.transform(
      { is_active: 'false', is_booking_only: 'false' },
      { type: 'body', metatype: UpdateFrameDto },
    )) as UpdateFrameDto;

    expect(updateDto.is_active).toBe(false);
    expect(updateDto.is_booking_only).toBe(false);

    const filterDto = (await pipe.transform(
      { isActive: 'false', isBookingOnly: 'false' },
      { type: 'query', metatype: AdminGetFramesQueryDto },
    )) as AdminGetFramesQueryDto;

    expect(filterDto.isActive).toBe(false);
    expect(filterDto.isBookingOnly).toBe(false);

    const accountFilter = (await pipe.transform(
      { isActive: 'false' },
      { type: 'query', metatype: GetAccountsQueryDto },
    )) as GetAccountsQueryDto;
    expect(accountFilter.isActive).toBe(false);

    const customerFilter = (await pipe.transform(
      { hasAccount: 'false' },
      { type: 'query', metatype: GetCustomersQueryDto },
    )) as GetCustomersQueryDto;
    expect(customerFilter.hasAccount).toBe(false);
  });

  it('creates frame as inactive without notifying users, then emits frame.activated when admin enables it', async () => {
    const emitter = new EventEmitter2();
    const emitted: Array<{ event: string; payload: any }> = [];
    emitter.on('frame.released', (payload) => emitted.push({ event: 'frame.released', payload }));
    emitter.on('frame.activated', (payload) => emitted.push({ event: 'frame.activated', payload }));

    const storedFrames = new Map<string, any>();
    const framesService = {
      create: async (data: any) => {
        const record = { id: 'frame-1', ...data };
        storedFrames.set(record.id, record);
        return record;
      },
      findOne: async (id: string) => storedFrames.get(id),
      update: async (id: string, patch: any) => {
        const current = storedFrames.get(id);
        const next = { ...current, ...patch };
        storedFrames.set(id, next);
        return next;
      },
    };
    const storageService = {
      uploadFile: async (folder: string) => `https://cdn.example.com/${folder}/test.png`,
    };
    const controller = new FramesController(
      storageService as any,
      framesService as any,
      {} as any,
      emitter,
    );

    const pngBuffer = await makePngWithSlotHole();
    const dto = (await pipe.transform(
      {
        name: 'New Inactive Frame',
        aspect_ratio: FrameAspectRatio.STRIP_1X4,
        session_type_supported: SessionTypeSupported.SINGLE,
        sort_order: '0',
        is_active: 'false',
        is_booking_only: 'false',
        layout_config: JSON.stringify({
          canvas_width: 221,
          canvas_height: 959,
          slots: [{ x: 20, y: 40, width: 180, height: 180 }],
        }),
      },
      { type: 'body', metatype: CreateFrameDto },
    )) as CreateFrameDto;

    const created = await controller.create(
      { originalname: 'frame.png', buffer: pngBuffer } as Express.Multer.File,
      dto,
      { id: 'admin-1' },
    );

    expect(created.is_active).toBe(false);
    expect(created.is_booking_only).toBe(false);
    expect(emitted).toHaveLength(0);

    const activateDto = (await pipe.transform(
      { is_active: true },
      { type: 'body', metatype: UpdateFrameDto },
    )) as UpdateFrameDto;

    const activated = await controller.update('frame-1', undefined, activateDto, { id: 'admin-1' });
    expect(activated.is_active).toBe(true);
    expect(emitted).toEqual([
      {
        event: 'frame.activated',
        payload: { frame: expect.objectContaining({ id: 'frame-1', is_active: true }), actorId: 'admin-1' },
      },
    ]);
  });

  it('does not broadcast frame.activated for booking-only frames', async () => {
    const emitter = new EventEmitter2();
    const emitted: string[] = [];
    emitter.on('frame.activated', () => emitted.push('frame.activated'));

    const stored = { id: 'booking-frame-1', name: 'Event Frame', is_active: false, is_booking_only: true };
    const framesService = {
      findOne: async () => stored,
      update: async (_id: string, patch: any) => ({ ...stored, ...patch }),
    };
    const controller = new FramesController({} as any, framesService as any, {} as any, emitter);

    await controller.update('booking-frame-1', undefined, { is_active: true }, { id: 'admin-1' });
    expect(emitted).toHaveLength(0);
  });
});
