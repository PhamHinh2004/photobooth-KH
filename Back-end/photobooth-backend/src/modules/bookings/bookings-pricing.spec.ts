import { BadRequestException, ValidationPipe } from '@nestjs/common';

jest.mock('@nestjs/event-emitter', () => ({
  OnEvent: () => () => undefined,
  EventEmitter2: class EventEmitter2 {
    emit = jest.fn();
  },
}));

import { AddonsService } from '../addons/addons.service';
import { UpdateAddonDto } from '../addons/dto/update-addon.dto';
import {
  Addon,
  AddonCategory,
  BOOKING_PRICING_CODES,
} from '../addons/entities/addon.entity';
import { BookingsService } from './bookings.service';

describe('Dynamic Booking Pricing (shared addon table)', () => {
  const createInMemoryAddonRepo = (initialRows: Partial<Addon>[]) => {
    let rows: Addon[] = initialRows.map((item, idx) => ({
      id: item.id || `00000000-0000-4000-8000-00000000000${idx + 1}`,
      code: item.code ?? null,
      name: item.name || 'Item',
      description: item.description ?? null,
      price: item.price ?? 0,
      category: item.category || AddonCategory.EQUIPMENT,
      tag: item.tag ?? null,
      icon_url: item.icon_url ?? null,
      metadata: item.metadata ?? null,
      is_active: item.is_active ?? true,
      is_free: item.is_free ?? false,
      sort_order: item.sort_order ?? idx + 1,
      created_at: new Date('2026-01-01T00:00:00Z'),
      updated_at: new Date('2026-01-01T00:00:00Z'),
    }));

    return {
      rows: () => rows,
      find: jest.fn(async (opts?: any) => {
        if (!opts?.where) return [...rows];
        return rows.filter((row) => {
          if (opts.where.is_active !== undefined && row.is_active !== opts.where.is_active) {
            return false;
          }
          if (opts.where.category) {
            const val = opts.where.category._value ?? opts.where.category;
            if (Array.isArray(val) ? !val.includes(row.category) : row.category !== val) {
              return false;
            }
          }
          return true;
        });
      }),
      findBy: jest.fn(async (where: any) => {
        return rows.filter((row) => {
          if (where.is_active !== undefined && row.is_active !== where.is_active) return false;
          if (where.id) {
            const ids = where.id._value ?? [where.id];
            if (!ids.includes(row.id)) return false;
          }
          if (where.category) {
            const cats = where.category._value ?? [where.category];
            if (!cats.includes(row.category)) return false;
          }
          return true;
        });
      }),
      findOne: jest.fn(async ({ where }: any) => {
        return rows.find((r) => r.id === where.id) || null;
      }),
      save: jest.fn(async (entity: Addon) => {
        const idx = rows.findIndex((r) => r.id === entity.id);
        entity.updated_at = new Date();
        if (idx >= 0) {
          rows[idx] = entity;
        } else {
          rows.push(entity);
        }
        return entity;
      }),
      remove: jest.fn(async (entity: Addon) => {
        rows = rows.filter((r) => r.id !== entity.id);
        return entity;
      }),
    };
  };

  const buildSampleRows = (): Partial<Addon>[] => [
    {
      id: '11111111-1111-4111-8111-111111111111',
      code: BOOKING_PRICING_CODES.HOURLY_RATE,
      name: 'Đơn giá thuê theo giờ',
      price: 1500000,
      category: AddonCategory.BASE_PRICING,
      metadata: {
        min_duration_hours: 2,
        free_frames_limit: 2,
        early_bird_enabled: true,
        early_bird_days: 10,
        early_bird_discount_pct: 15,
        setup_buffer_minutes: 60,
        cleanup_buffer_minutes: 30,
        hold_duration_minutes: 20,
      },
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      code: BOOKING_PRICING_CODES.EXTRA_FRAME_FEE,
      name: 'Phụ phí thêm Frame',
      price: 80000,
      category: AddonCategory.BASE_PRICING,
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      code: BOOKING_PRICING_CODES.TRAVEL_HCM_OUTER,
      name: 'Ngoại thành TP.HCM',
      price: 250000,
      category: AddonCategory.TRAVEL_FEE,
      metadata: {
        name_en: 'Outer HCMC',
        match_type: 'city_and_district',
        provinces: ['hồ chí minh', 'hcm'],
        districts: ['củ chi', 'nhà bè'],
        priority: 10,
      },
    },
    {
      id: '44444444-4444-4444-8444-444444444444',
      code: BOOKING_PRICING_CODES.TRAVEL_HCM_INNER,
      name: 'Nội thành TP.HCM',
      price: 0,
      is_free: true,
      category: AddonCategory.TRAVEL_FEE,
      metadata: {
        name_en: 'Inner HCMC',
        match_type: 'city_only',
        provinces: ['hồ chí minh', 'hcm'],
        districts: [],
        priority: 20,
      },
    },
    {
      id: '55555555-5555-4555-8555-555555555555',
      code: BOOKING_PRICING_CODES.TRAVEL_OTHER_PROVINCES,
      name: 'Tỉnh thành khác',
      price: 900000,
      category: AddonCategory.TRAVEL_FEE,
      metadata: {
        name_en: 'Other Provinces',
        match_type: 'fallback',
        provinces: [],
        districts: [],
        priority: 999,
      },
    },
    {
      id: '66666666-6666-4666-8666-666666666666',
      name: 'Backdrop Y2K',
      price: 800000,
      category: AddonCategory.EQUIPMENT,
    },
  ];

  it('excludes base_pricing and travel_fee rows from public customer addons list', async () => {
    const repo = createInMemoryAddonRepo(buildSampleRows());
    const addonsService = new AddonsService(repo as any);

    const publicAddons = await addonsService.findPublicActive('vi');

    expect(publicAddons).toHaveLength(1);
    expect(publicAddons[0].name).toBe('Backdrop Y2K');
  });

  it('prevents deleting protected system pricing rows and disabling hourly rate', async () => {
    const repo = createInMemoryAddonRepo(buildSampleRows());
    const addonsService = new AddonsService(repo as any);

    await expect(
      addonsService.remove('11111111-1111-4111-8111-111111111111'),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      addonsService.update('11111111-1111-4111-8111-111111111111', { is_active: false }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('calculates dynamic booking price using updated admin config, travel zones, and ignores non-customer addon IDs', async () => {
    const repo = createInMemoryAddonRepo(buildSampleRows());
    const addonsService = new AddonsService(repo as any);
    const subscriptionsService = {
      getEffectiveBenefits: jest.fn().mockResolvedValue({
        tier: 'free',
        booking_discount_pct: 0,
        free_extra_frames: 0,
      }),
    };

    const bookingsService = new BookingsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      repo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      subscriptionsService as any,
      undefined,
      undefined,
      undefined,
      addonsService,
    );

    const start = new Date(Date.now() + 20 * 24 * 3600 * 1000);
    const end = new Date(start.getTime() + 3 * 3600 * 1000);

    const result = await bookingsService.calculatePrice({
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      city: 'Thành phố Hồ Chí Minh',
      district: 'Huyện Củ Chi',
      frame_ids: ['f1', 'f2', 'f3'], // 1 extra frame * 80,000
      // Includes a valid customer addon AND attempts to inject the hourly-rate system row ID
      addon_ids: [
        '66666666-6666-4666-8666-666666666666',
        '11111111-1111-4111-8111-111111111111',
      ],
    });

    // 3h * 1,500,000 = 4,500,000 + 80,000 (extra frame) + 800,000 (Backdrop) = 5,380,000
    expect(result.hourly_rate).toBe(1500000);
    expect(result.hourly_total).toBe(4500000);
    expect(result.extra_frames_total).toBe(80000);
    expect(result.addons_total).toBe(800000);
    expect(result.subtotal).toBe(5380000);
    // Early bird 15% (>= 10 days): round(5,380,000 * 0.15) = 807,000
    expect(result.early_bird_applied).toBe(true);
    expect(result.early_bird_discount_amount).toBe(807000);
    // Travel fee: Outer HCMC = 250,000
    expect(result.travel_fee).toBe(250000);
    expect(result.travel_zone_code).toBe(BOOKING_PRICING_CODES.TRAVEL_HCM_OUTER);
    expect(result.total).toBe(5380000 - 807000 + 250000);

    // Admin updates hourly rate to 2,000,000 -> cache invalidates immediately
    await addonsService.update('11111111-1111-4111-8111-111111111111', { price: 2000000 });
    const updatedResult = await bookingsService.calculatePrice({
      start_at: start.toISOString(),
      end_at: end.toISOString(),
      city: 'Thành phố Đà Nẵng',
      district: 'Quận Hải Châu',
    });

    expect(updatedResult.hourly_rate).toBe(2000000);
    expect(updatedResult.hourly_total).toBe(6000000);
    expect(updatedResult.travel_fee).toBe(900000);
    expect(updatedResult.travel_zone_code).toBe(BOOKING_PRICING_CODES.TRAVEL_OTHER_PROVINCES);
  });

  it('allows partial PATCH updates through global ValidationPipe without injecting default category/price/status', async () => {
    const repo = createInMemoryAddonRepo(buildSampleRows());
    const addonsService = new AddonsService(repo as any);
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    });

    const hourlyDto = (await pipe.transform(
      {
        price: 400000,
        is_free: false,
        metadata: {
          min_duration_hours: 1,
          free_frames_limit: 2,
          early_bird_enabled: true,
          early_bird_days: 14,
          early_bird_discount_pct: 10,
          setup_buffer_minutes: 90,
          cleanup_buffer_minutes: 30,
          hold_duration_minutes: 15,
        },
      },
      { type: 'body', metatype: UpdateAddonDto },
    )) as UpdateAddonDto;

    expect(hourlyDto.category).toBeUndefined();
    expect(hourlyDto.is_active).toBeUndefined();
    expect(hourlyDto.sort_order).toBeUndefined();

    const updatedHourly = await addonsService.update(
      '11111111-1111-4111-8111-111111111111',
      hourlyDto,
    );
    expect(updatedHourly.category).toBe(AddonCategory.BASE_PRICING);
    expect(updatedHourly.price).toBe(400000);
    expect(updatedHourly.is_active).toBe(true);
    expect(updatedHourly.metadata?.min_duration_hours).toBe(1);

    const extraFrameDto = (await pipe.transform(
      { price: 50000, is_free: false },
      { type: 'body', metatype: UpdateAddonDto },
    )) as UpdateAddonDto;
    const updatedExtraFrame = await addonsService.update(
      '22222222-2222-4222-8222-222222222222',
      extraFrameDto,
    );
    expect(updatedExtraFrame.category).toBe(AddonCategory.BASE_PRICING);
    expect(updatedExtraFrame.price).toBe(50000);

    const toggleZoneDto = (await pipe.transform(
      { is_active: false },
      { type: 'body', metatype: UpdateAddonDto },
    )) as UpdateAddonDto;
    const toggledZone = await addonsService.update(
      '33333333-3333-4333-8333-333333333333',
      toggleZoneDto,
    );
    expect(toggledZone.category).toBe(AddonCategory.TRAVEL_FEE);
    expect(toggledZone.price).toBe(250000);
    expect(toggledZone.is_active).toBe(false);
  });
});
