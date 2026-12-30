import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  Addon,
  AddonCategory,
  BOOKING_PRICING_CODES,
  CUSTOMER_ADDON_CATEGORIES,
  PRICING_ADDON_CATEGORIES,
  PROTECTED_SYSTEM_ADDON_CODES,
} from './entities/addon.entity';
import { CreateAddonDto } from './dto/create-addon.dto';
import { UpdateAddonDto } from './dto/update-addon.dto';
import { QueryAddonDto } from './dto/query-addon.dto';
import { RequestLang } from '../../../core/utils/request-lang.util';

export type TravelZoneMatchType = 'city_and_district' | 'city_only' | 'fallback';

export interface TravelFeeZoneConfig {
  id: string;
  code: string | null;
  name: string;
  name_en: string;
  description: string | null;
  fee: number;
  is_free: boolean;
  match_type: TravelZoneMatchType;
  provinces: string[];
  districts: string[];
  priority: number;
  is_active: boolean;
  sort_order: number;
}

export interface BookingPricingConfig {
  hourly_rate: number;
  hourly_rate_addon_id: string | null;
  extra_frame_price: number;
  extra_frame_addon_id: string | null;
  free_frames_limit: number;
  early_bird_enabled: boolean;
  early_bird_days: number;
  early_bird_discount_pct: number;
  min_duration_hours: number;
  setup_buffer_minutes: number;
  cleanup_buffer_minutes: number;
  hold_duration_minutes: number;
  travel_zones: TravelFeeZoneConfig[];
  updated_at: string;
}

export const DEFAULT_BOOKING_PRICING_FALLBACK = {
  hourly_rate: 1200000,
  extra_frame_price: 50000,
  free_frames_limit: 2,
  early_bird_enabled: true,
  early_bird_days: 14,
  early_bird_discount_pct: 10,
  min_duration_hours: 2,
  setup_buffer_minutes: 90,
  cleanup_buffer_minutes: 30,
  hold_duration_minutes: 15,
} as const;

const ADDON_EN_BY_NAME: Record<string, { name: string; description: string; tag?: string }> = {
  'thiết kế frame in độc quyền theo nhận diện': {
    name: 'Custom Brand-Identity Print Frame Design',
    description:
      'Dedicated designer creates 3 custom demo layouts 5 days before your event with unlimited revisions',
    tag: 'Most Popular',
  },
  'nâng cấp kiosk màn hình 4k 43-inch cảm ứng': {
    name: '4K 43-Inch Touchscreen Kiosk Upgrade',
    description:
      'Premium metallic standing photobooth kiosk with an ultra-large 4K display and signature RGB LED trim',
    tag: 'Luxury',
  },
  'ai filter độc quyền thương hiệu / tone tiệc': {
    name: 'Exclusive Brand / Party-Tone AI Filters',
    description:
      'Smart studio skin-smoothing AI filters plus anime and cyberpunk transformation styles',
    tag: 'AI Exclusive',
  },
  'backdrop kim tuyến lấp lánh y2k metallic hologram': {
    name: 'Y2K Metallic Hologram Sequin Backdrop',
    description:
      '2.4m × 2.4m shimmering backdrop with stage-ready reflective lighting effects for party photos',
  },
  'cuốn album lưu niệm ký tên cho khách mời': {
    name: 'Guestbook Keepsake Photo Album',
    description:
      'Foil-stamped leather or linen cover album with metallic markers and instant-photo mounting tape',
  },
  'màn hình phụ live slideshow chiếu trực tiếp sân khấu': {
    name: 'Secondary Live Slideshow Stage Display',
    description:
      'Sync captured photos live to the event main LED screen via HDMI or Cloud',
  },
  'bộ phụ kiện props chụp hình độc quyền y2k': {
    name: 'Exclusive Y2K Photobooth Props Kit',
    description:
      'Y2K pixel sunglasses, bunny-ear headbands, and witty handheld hashtag signs',
    tag: 'Free',
  },
};

const ADDON_TAG_EN: Record<string, string> = {
  'phổ biến nhất': 'Most Popular',
  'sang trọng': 'Luxury',
  'độc quyền ai': 'AI Exclusive',
  'miễn phí': 'Free',
  'mới': 'New',
  'nổi bật': 'Featured',
};

const DEFAULT_ADDONS: Partial<Addon>[] = [
  {
    name: 'Thiết kế Frame in độc quyền theo nhận diện',
    description: 'Designer vẽ riêng 3 mẫu demo duyệt trước tiệc 5 ngày, chỉnh sửa thoải mái',
    price: 500000,
    category: AddonCategory.DESIGN,
    tag: 'Phổ biến nhất',
    is_free: false,
    is_active: true,
    sort_order: 1,
  },
  {
    name: 'Nâng cấp Kiosk màn hình 4K 43-inch cảm ứng',
    description: 'Bốt chụp dáng đứng vỏ kim loại cao cấp, màn hình 4K siêu lớn, viền LED RGB sang trọng',
    price: 1200000,
    category: AddonCategory.EQUIPMENT,
    tag: 'Sang trọng',
    is_free: false,
    is_active: true,
    sort_order: 2,
  },
  {
    name: 'AI Filter độc quyền thương hiệu / Tone tiệc',
    description: 'Bộ lọc AI thông minh làm mịn sáng da studio, filter biến hóa phong cách anime/cyberpunk',
    price: 800000,
    category: AddonCategory.DIGITAL,
    tag: 'Độc quyền AI',
    is_free: false,
    is_active: true,
    sort_order: 3,
  },
  {
    name: 'Backdrop kim tuyến lấp lánh Y2K Metallic Hologram',
    description: 'Kích thước 2.4m x 2.4m, hiệu ứng bắt sáng sân khấu cực kỳ bắt mắt dưới ánh đèn tiệc',
    price: 800000,
    category: AddonCategory.EQUIPMENT,
    tag: null,
    is_free: false,
    is_active: true,
    sort_order: 4,
  },
  {
    name: 'Cuốn Album lưu niệm ký tên cho khách mời',
    description: 'Bìa da hoặc vải lụa ép kim, kèm bộ bút nhũ màu và keo dán ảnh lấy ngay vào sổ ký tên',
    price: 600000,
    category: AddonCategory.PREMIUM,
    tag: null,
    is_free: false,
    is_active: true,
    sort_order: 5,
  },
  {
    name: 'Màn hình phụ Live Slideshow chiếu trực tiếp sân khấu',
    description: 'Đồng bộ ảnh vừa chụp hiển thị ngay lên màn hình LED chính của sự kiện qua HDMI/Cloud',
    price: 1200000,
    category: AddonCategory.EQUIPMENT,
    tag: null,
    is_free: false,
    is_active: true,
    sort_order: 6,
  },
  {
    name: 'Bộ phụ kiện Props chụp hình độc quyền Y2K',
    description: 'Kính râm pixel Y2K, băng đô tai thỏ, bảng cầm tay hashtag dí dỏm',
    price: 0,
    category: AddonCategory.PROPS,
    tag: 'Miễn phí',
    is_free: true,
    is_active: true,
    sort_order: 7,
  },
];

const DEFAULT_PRICING_ADDONS: Partial<Addon>[] = [
  {
    code: BOOKING_PRICING_CODES.HOURLY_RATE,
    name: 'Đơn giá thuê Photobooth theo giờ',
    description: 'Giá thuê buồng chụp sự kiện cơ bản tính theo mỗi giờ (in ảnh không giới hạn)',
    price: DEFAULT_BOOKING_PRICING_FALLBACK.hourly_rate,
    category: AddonCategory.BASE_PRICING,
    tag: 'Đơn giá chuẩn',
    is_free: false,
    is_active: true,
    sort_order: 1,
    metadata: {
      min_duration_hours: DEFAULT_BOOKING_PRICING_FALLBACK.min_duration_hours,
      free_frames_limit: DEFAULT_BOOKING_PRICING_FALLBACK.free_frames_limit,
      early_bird_enabled: DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_enabled,
      early_bird_days: DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_days,
      early_bird_discount_pct: DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_discount_pct,
      setup_buffer_minutes: DEFAULT_BOOKING_PRICING_FALLBACK.setup_buffer_minutes,
      cleanup_buffer_minutes: DEFAULT_BOOKING_PRICING_FALLBACK.cleanup_buffer_minutes,
      hold_duration_minutes: DEFAULT_BOOKING_PRICING_FALLBACK.hold_duration_minutes,
    },
  },
  {
    code: BOOKING_PRICING_CODES.EXTRA_FRAME_FEE,
    name: 'Phụ phí thêm mẫu Frame vượt hạn mức',
    description: 'Chi phí tính thêm cho mỗi mẫu frame vượt quá số frame miễn phí tiêu chuẩn',
    price: DEFAULT_BOOKING_PRICING_FALLBACK.extra_frame_price,
    category: AddonCategory.BASE_PRICING,
    tag: 'Phụ phí Frame',
    is_free: false,
    is_active: true,
    sort_order: 2,
    metadata: {},
  },
  {
    code: BOOKING_PRICING_CODES.TRAVEL_HCM_OUTER,
    name: 'Ngoại thành TP.HCM',
    description: 'Áp dụng cho các huyện ngoại thành xa của TP. Hồ Chí Minh',
    price: 200000,
    category: AddonCategory.TRAVEL_FEE,
    tag: 'TP.HCM Ngoại thành',
    is_free: false,
    is_active: true,
    sort_order: 1,
    metadata: {
      name_en: 'Outer Ho Chi Minh City',
      match_type: 'city_and_district',
      provinces: ['hồ chí minh', 'hcm'],
      districts: ['củ chi', 'cần giờ', 'hóc môn', 'bình chánh', 'nhà bè'],
      priority: 10,
    },
  },
  {
    code: BOOKING_PRICING_CODES.TRAVEL_HCM_INNER,
    name: 'Nội thành TP.HCM',
    description: 'Miễn phí vận chuyển & lắp đặt trong khu vực nội thành TP.HCM',
    price: 0,
    category: AddonCategory.TRAVEL_FEE,
    tag: 'Miễn phí',
    is_free: true,
    is_active: true,
    sort_order: 2,
    metadata: {
      name_en: 'Inner Ho Chi Minh City',
      match_type: 'city_only',
      provinces: ['hồ chí minh', 'hcm'],
      districts: [],
      priority: 20,
    },
  },
  {
    code: BOOKING_PRICING_CODES.TRAVEL_NEARBY_SOUTH,
    name: 'Tỉnh lân cận miền Nam',
    description: 'Bình Dương, Đồng Nai, Long An, Bà Rịa - Vũng Tàu, Tây Ninh, Tiền Giang',
    price: 500000,
    category: AddonCategory.TRAVEL_FEE,
    tag: 'Lân cận',
    is_free: false,
    is_active: true,
    sort_order: 3,
    metadata: {
      name_en: 'Nearby Southern Province',
      match_type: 'city_only',
      provinces: [
        'bình dương',
        'đồng nai',
        'long an',
        'bà rịa',
        'vũng tàu',
        'tây ninh',
        'tiền giang',
      ],
      districts: [],
      priority: 30,
    },
  },
  {
    code: BOOKING_PRICING_CODES.TRAVEL_NORTH,
    name: 'Khu vực Miền Bắc & Hà Nội',
    description: 'Hà Nội và các tỉnh thành khu vực Miền Bắc / Bắc Trung Bộ',
    price: 1500000,
    category: AddonCategory.TRAVEL_FEE,
    tag: 'Miền Bắc',
    is_free: false,
    is_active: true,
    sort_order: 4,
    metadata: {
      name_en: 'Northern Region & Hanoi',
      match_type: 'city_only',
      provinces: [
        'hà nội', 'hải phòng', 'quảng ninh', 'bắc ninh', 'hà nam', 'hải dương', 'hưng yên',
        'nam định', 'ninh bình', 'thái bình', 'vĩnh phúc', 'thanh hóa', 'nghệ an', 'hà tĩnh',
        'hà giang', 'cao bằng', 'bắc kạn', 'tuyên quang', 'lào cai', 'yên bái', 'thái nguyên',
        'lạng sơn', 'bắc giang', 'phú thọ', 'điện biên', 'lai châu', 'sơn la', 'hòa bình',
      ],
      districts: [],
      priority: 40,
    },
  },
  {
    code: BOOKING_PRICING_CODES.TRAVEL_OTHER_PROVINCES,
    name: 'Miền Trung, Tây Nguyên & Miền Tây',
    description: 'Mức phí mặc định cho các tỉnh thành khác ngoài các khu vực đã cấu hình',
    price: 1000000,
    category: AddonCategory.TRAVEL_FEE,
    tag: 'Mặc định tỉnh khác',
    is_free: false,
    is_active: true,
    sort_order: 5,
    metadata: {
      name_en: 'Central, Highlands & Mekong Delta',
      match_type: 'fallback',
      provinces: [],
      districts: [],
      priority: 999,
    },
  },
];

@Injectable()
export class AddonsService implements OnModuleInit {
  private readonly logger = new Logger(AddonsService.name);
  private pricingCache: { value: BookingPricingConfig; expiresAt: number } | null = null;
  private readonly PRICING_CACHE_TTL_MS = 60_000;

  constructor(
    @InjectRepository(Addon)
    private readonly addonRepo: Repository<Addon>,
  ) {}

  async onModuleInit() {
    try {
      const customerAddonCount = await this.addonRepo.count({
        where: { category: In(CUSTOMER_ADDON_CATEGORIES) },
      });
      if (customerAddonCount === 0) {
        const entities = DEFAULT_ADDONS.map((item) => this.addonRepo.create(item));
        await this.addonRepo.save(entities);
        this.logger.log(`Đã seed ${entities.length} dịch vụ Add-ons mặc định vào database.`);
      }

      const defaultCodes = DEFAULT_PRICING_ADDONS.map((item) => item.code).filter(Boolean) as string[];
      const existingPricing = await this.addonRepo.find({
        where: { code: In(defaultCodes) },
        select: { id: true, code: true },
      });
      const existingCodeSet = new Set(existingPricing.map((row) => row.code));
      const missingPricing = DEFAULT_PRICING_ADDONS.filter(
        (item) => item.code && !existingCodeSet.has(item.code),
      );

      if (missingPricing.length > 0) {
        const pricingEntities = missingPricing.map((item) => this.addonRepo.create(item));
        await this.addonRepo.save(pricingEntities);
        this.invalidatePricingCache();
        this.logger.log(
          `Đã seed ${pricingEntities.length} cấu hình bảng giá Booking mặc định vào bảng addon.`,
        );
      }
    } catch (error) {
      this.logger.warn(`Không thể auto-seed add-ons/bảng giá khi khởi động: ${(error as Error).message}`);
    }
  }

  invalidatePricingCache() {
    this.pricingCache = null;
  }

  private normalizeStringList(input: unknown): string[] {
    if (!Array.isArray(input)) return [];
    return Array.from(
      new Set(
        input
          .map((item) => String(item ?? '').trim().toLowerCase())
          .filter(Boolean),
      ),
    );
  }

  private toFiniteNumber(value: unknown, fallback: number, min = 0, max?: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    const clampedMin = Math.max(min, parsed);
    return max !== undefined ? Math.min(max, clampedMin) : clampedMin;
  }

  private sanitizePricingMetadata(
    category: string,
    code: string | null | undefined,
    metadata?: Record<string, any> | null,
  ): Record<string, any> | null {
    if (!metadata || typeof metadata !== 'object') {
      return metadata ?? null;
    }

    if (category === AddonCategory.BASE_PRICING && code === BOOKING_PRICING_CODES.HOURLY_RATE) {
      return {
        ...metadata,
        min_duration_hours: Math.round(
          this.toFiniteNumber(
            metadata.min_duration_hours,
            DEFAULT_BOOKING_PRICING_FALLBACK.min_duration_hours,
            1,
            24,
          ),
        ),
        free_frames_limit: Math.round(
          this.toFiniteNumber(
            metadata.free_frames_limit,
            DEFAULT_BOOKING_PRICING_FALLBACK.free_frames_limit,
            0,
            100,
          ),
        ),
        early_bird_enabled:
          metadata.early_bird_enabled !== undefined
            ? Boolean(metadata.early_bird_enabled)
            : DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_enabled,
        early_bird_days: Math.round(
          this.toFiniteNumber(
            metadata.early_bird_days,
            DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_days,
            1,
            365,
          ),
        ),
        early_bird_discount_pct: this.toFiniteNumber(
          metadata.early_bird_discount_pct,
          DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_discount_pct,
          0,
          100,
        ),
        setup_buffer_minutes: Math.round(
          this.toFiniteNumber(
            metadata.setup_buffer_minutes,
            DEFAULT_BOOKING_PRICING_FALLBACK.setup_buffer_minutes,
            0,
            360,
          ),
        ),
        cleanup_buffer_minutes: Math.round(
          this.toFiniteNumber(
            metadata.cleanup_buffer_minutes,
            DEFAULT_BOOKING_PRICING_FALLBACK.cleanup_buffer_minutes,
            0,
            360,
          ),
        ),
        hold_duration_minutes: Math.round(
          this.toFiniteNumber(
            metadata.hold_duration_minutes,
            DEFAULT_BOOKING_PRICING_FALLBACK.hold_duration_minutes,
            5,
            120,
          ),
        ),
      };
    }

    if (category === AddonCategory.TRAVEL_FEE) {
      const rawMatchType = String(metadata.match_type || 'city_only');
      const matchType: TravelZoneMatchType =
        rawMatchType === 'city_and_district' || rawMatchType === 'fallback'
          ? rawMatchType
          : 'city_only';

      return {
        ...metadata,
        name_en: typeof metadata.name_en === 'string' ? metadata.name_en.trim() : '',
        match_type: matchType,
        provinces: this.normalizeStringList(metadata.provinces),
        districts: this.normalizeStringList(metadata.districts),
        priority: Math.round(this.toFiniteNumber(metadata.priority, 50, 0, 9999)),
      };
    }

    return metadata;
  }

  private mapTravelZone(row: Addon): TravelFeeZoneConfig {
    const meta = (row.metadata || {}) as Record<string, any>;
    const rawMatchType = String(meta.match_type || 'city_only');
    const matchType: TravelZoneMatchType =
      rawMatchType === 'city_and_district' || rawMatchType === 'fallback'
        ? rawMatchType
        : 'city_only';

    return {
      id: row.id,
      code: row.code,
      name: row.name,
      name_en: typeof meta.name_en === 'string' && meta.name_en.trim() ? meta.name_en.trim() : row.name,
      description: row.description,
      fee: row.is_free ? 0 : Math.max(0, Number(row.price || 0)),
      is_free: Boolean(row.is_free) || Number(row.price || 0) === 0,
      match_type: matchType,
      provinces: this.normalizeStringList(meta.provinces),
      districts: this.normalizeStringList(meta.districts),
      priority: Math.round(this.toFiniteNumber(meta.priority, row.sort_order ?? 50, 0, 9999)),
      is_active: Boolean(row.is_active),
      sort_order: Number(row.sort_order ?? 0),
    };
  }

  async getBookingPricingConfig(forceRefresh = false): Promise<BookingPricingConfig> {
    const now = Date.now();
    if (!forceRefresh && this.pricingCache && this.pricingCache.expiresAt > now) {
      return this.pricingCache.value;
    }

    const rows = await this.addonRepo.find({
      where: { category: In(PRICING_ADDON_CATEGORIES) },
      order: { sort_order: 'ASC', created_at: 'ASC' },
    });

    const hourlyRow = rows.find((r) => r.code === BOOKING_PRICING_CODES.HOURLY_RATE);
    const extraFrameRow = rows.find((r) => r.code === BOOKING_PRICING_CODES.EXTRA_FRAME_FEE);
    const hourlyMeta = (hourlyRow?.metadata || {}) as Record<string, any>;

    const travelZones = rows
      .filter((r) => r.category === AddonCategory.TRAVEL_FEE && r.is_active)
      .map((r) => this.mapTravelZone(r))
      .sort((a, b) => a.priority - b.priority || a.sort_order - b.sort_order);

    const latestUpdatedAtMs = rows.reduce((maxMs, row) => {
      const t = row.updated_at ? new Date(row.updated_at).getTime() : 0;
      return Math.max(maxMs, Number.isFinite(t) ? t : 0);
    }, 0);

    const config: BookingPricingConfig = {
      hourly_rate: hourlyRow
        ? Math.max(0, Number(hourlyRow.price ?? DEFAULT_BOOKING_PRICING_FALLBACK.hourly_rate))
        : DEFAULT_BOOKING_PRICING_FALLBACK.hourly_rate,
      hourly_rate_addon_id: hourlyRow?.id || null,
      extra_frame_price: extraFrameRow
        ? extraFrameRow.is_free
          ? 0
          : Math.max(0, Number(extraFrameRow.price ?? DEFAULT_BOOKING_PRICING_FALLBACK.extra_frame_price))
        : DEFAULT_BOOKING_PRICING_FALLBACK.extra_frame_price,
      extra_frame_addon_id: extraFrameRow?.id || null,
      free_frames_limit: Math.round(
        this.toFiniteNumber(
          hourlyMeta.free_frames_limit,
          DEFAULT_BOOKING_PRICING_FALLBACK.free_frames_limit,
          0,
          100,
        ),
      ),
      early_bird_enabled:
        hourlyMeta.early_bird_enabled !== undefined
          ? Boolean(hourlyMeta.early_bird_enabled)
          : DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_enabled,
      early_bird_days: Math.round(
        this.toFiniteNumber(
          hourlyMeta.early_bird_days,
          DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_days,
          1,
          365,
        ),
      ),
      early_bird_discount_pct: this.toFiniteNumber(
        hourlyMeta.early_bird_discount_pct,
        DEFAULT_BOOKING_PRICING_FALLBACK.early_bird_discount_pct,
        0,
        100,
      ),
      min_duration_hours: Math.round(
        this.toFiniteNumber(
          hourlyMeta.min_duration_hours,
          DEFAULT_BOOKING_PRICING_FALLBACK.min_duration_hours,
          1,
          24,
        ),
      ),
      setup_buffer_minutes: Math.round(
        this.toFiniteNumber(
          hourlyMeta.setup_buffer_minutes,
          DEFAULT_BOOKING_PRICING_FALLBACK.setup_buffer_minutes,
          0,
          360,
        ),
      ),
      cleanup_buffer_minutes: Math.round(
        this.toFiniteNumber(
          hourlyMeta.cleanup_buffer_minutes,
          DEFAULT_BOOKING_PRICING_FALLBACK.cleanup_buffer_minutes,
          0,
          360,
        ),
      ),
      hold_duration_minutes: Math.round(
        this.toFiniteNumber(
          hourlyMeta.hold_duration_minutes,
          DEFAULT_BOOKING_PRICING_FALLBACK.hold_duration_minutes,
          5,
          120,
        ),
      ),
      travel_zones: travelZones,
      updated_at: latestUpdatedAtMs ? new Date(latestUpdatedAtMs).toISOString() : new Date().toISOString(),
    };

    this.pricingCache = {
      value: config,
      expiresAt: now + this.PRICING_CACHE_TTL_MS,
    };

    return config;
  }

  resolveTravelZone(
    zones: TravelFeeZoneConfig[],
    district?: string,
    city?: string,
  ): { fee: number; zone: TravelFeeZoneConfig | null } {
    if (!district && !city) {
      return { fee: 0, zone: null };
    }

    const normalizedCity = (city || '').trim().toLowerCase();
    const normalizedDistrict = (district || '').trim().toLowerCase();

    const orderedZones = [...zones]
      .filter((z) => z.is_active)
      .sort((a, b) => a.priority - b.priority || a.sort_order - b.sort_order);

    for (const zone of orderedZones) {
      if (zone.match_type === 'city_and_district') {
        const cityMatched =
          zone.provinces.length === 0 ||
          zone.provinces.some((p) => normalizedCity.includes(p));
        const districtMatched =
          zone.districts.length > 0 &&
          zone.districts.some((d) => normalizedDistrict.includes(d));
        if (cityMatched && districtMatched) {
          return { fee: zone.is_free ? 0 : Number(zone.fee || 0), zone };
        }
      } else if (zone.match_type === 'city_only') {
        const matched = zone.provinces.some(
          (p) => normalizedCity.includes(p) || normalizedDistrict.includes(p),
        );
        if (matched) {
          return { fee: zone.is_free ? 0 : Number(zone.fee || 0), zone };
        }
      } else if (zone.match_type === 'fallback') {
        if (normalizedCity) {
          return { fee: zone.is_free ? 0 : Number(zone.fee || 0), zone };
        }
      }
    }

    return { fee: 0, zone: null };
  }

  async findPublicActive(lang: RequestLang = 'vi'): Promise<Addon[]> {
    const addons = await this.addonRepo.find({
      where: {
        is_active: true,
        category: In(CUSTOMER_ADDON_CATEGORIES),
      },
      order: { sort_order: 'ASC', created_at: 'ASC' },
    });

    if (lang !== 'en') return addons;

    return addons.map((addon) => {
      const matched = ADDON_EN_BY_NAME[(addon.name || '').trim().toLowerCase()];
      const tagLower = (addon.tag || '').trim().toLowerCase();
      const localizedTag = addon.tag
        ? matched?.tag || ADDON_TAG_EN[tagLower] || addon.tag
        : addon.tag;

      if (!matched) {
        return { ...addon, tag: localizedTag };
      }

      return {
        ...addon,
        name: matched.name,
        description: addon.description ? matched.description : addon.description,
        tag: localizedTag,
      };
    });
  }

  async findAllAdmin(query: QueryAddonDto): Promise<Addon[]> {
    const qb = this.addonRepo.createQueryBuilder('a');

    if (query.category === 'customer_addons') {
      qb.andWhere('a.category IN (:...customerCategories)', {
        customerCategories: CUSTOMER_ADDON_CATEGORIES,
      });
    } else if (query.category === 'pricing') {
      qb.andWhere('a.category IN (:...pricingCategories)', {
        pricingCategories: PRICING_ADDON_CATEGORIES,
      });
    } else if (query.category && query.category !== 'all') {
      qb.andWhere('a.category = :category', { category: query.category });
    }

    if (query.is_active === 'true' || query.is_active === 'false') {
      qb.andWhere('a.is_active = :isActive', { isActive: query.is_active === 'true' });
    }

    if (query.search) {
      qb.andWhere(
        '(a.name ILIKE :search OR a.description ILIKE :search OR a.tag ILIKE :search OR a.code ILIKE :search)',
        {
          search: `%${query.search}%`,
        },
      );
    }

    return qb.orderBy('a.sort_order', 'ASC').addOrderBy('a.created_at', 'ASC').getMany();
  }

  async findOne(id: string): Promise<Addon> {
    const addon = await this.addonRepo.findOne({ where: { id } });
    if (!addon) {
      throw new NotFoundException('Không tìm thấy dịch vụ Add-on');
    }
    return addon;
  }

  async create(dto: CreateAddonDto): Promise<Addon> {
    const category = dto.category || AddonCategory.EQUIPMENT;
    const normalizedCode = dto.code?.trim() ? dto.code.trim().toUpperCase() : null;
    const rawPrice = Number(dto.price ?? 0);
    const isFree = dto.is_free !== undefined ? Boolean(dto.is_free) : rawPrice === 0;
    const sanitizedMetadata = this.sanitizePricingMetadata(category, normalizedCode, dto.metadata);

    const entity = this.addonRepo.create({
      name: dto.name,
      description: dto.description?.trim() || null,
      code: normalizedCode,
      category,
      price: isFree ? 0 : rawPrice,
      is_free: isFree,
      is_active: dto.is_active ?? true,
      sort_order: dto.sort_order ?? 0,
      tag: dto.tag?.trim() || null,
      icon_url: dto.icon_url?.trim() || null,
      metadata: sanitizedMetadata,
    });
    const saved = await this.addonRepo.save(entity);
    if (PRICING_ADDON_CATEGORIES.includes(category)) {
      this.invalidatePricingCache();
    }
    return saved;
  }

  async update(id: string, dto: UpdateAddonDto): Promise<Addon> {
    const addon = await this.findOne(id);
    const previousCategory = addon.category as AddonCategory;

    const isProtected = Boolean(addon.code && PROTECTED_SYSTEM_ADDON_CODES.includes(addon.code));
    if (isProtected) {
      if (dto.code !== undefined && dto.code.trim().toUpperCase() !== addon.code) {
        throw new BadRequestException('Không thể thay đổi mã định danh của cấu hình giá hệ thống.');
      }
      if (dto.category !== undefined && dto.category !== addon.category) {
        throw new BadRequestException('Không thể thay đổi nhóm của cấu hình giá hệ thống.');
      }
      if (addon.code === BOOKING_PRICING_CODES.HOURLY_RATE && dto.is_active === false) {
        throw new BadRequestException('Không thể tắt đơn giá thuê theo giờ cốt lõi của hệ thống.');
      }
    }

    const nextCategory = dto.category ?? addon.category;
    const nextCode =
      dto.code !== undefined ? (dto.code?.trim() ? dto.code.trim().toUpperCase() : null) : addon.code;
    const nextIsFree =
      dto.is_free !== undefined
        ? Boolean(dto.is_free)
        : dto.price !== undefined
          ? Number(dto.price) === 0
          : addon.is_free;
    const nextPrice = nextIsFree ? 0 : dto.price !== undefined ? Number(dto.price) : addon.price;
    const mergedMetadata =
      dto.metadata !== undefined
        ? this.sanitizePricingMetadata(nextCategory, nextCode, {
            ...(addon.metadata || {}),
            ...dto.metadata,
          })
        : addon.metadata;

    if (dto.name !== undefined) addon.name = dto.name;
    if (dto.description !== undefined) addon.description = dto.description?.trim() || null;
    if (dto.is_active !== undefined) addon.is_active = Boolean(dto.is_active);
    if (dto.sort_order !== undefined) addon.sort_order = Number(dto.sort_order);

    addon.code = nextCode;
    addon.category = nextCategory;
    addon.is_free = nextIsFree;
    addon.price = nextPrice;
    addon.tag = dto.tag !== undefined ? dto.tag?.trim() || null : addon.tag;
    addon.icon_url = dto.icon_url !== undefined ? dto.icon_url?.trim() || null : addon.icon_url;
    addon.metadata = mergedMetadata;

    const saved = await this.addonRepo.save(addon);
    if (
      PRICING_ADDON_CATEGORIES.includes(previousCategory) ||
      PRICING_ADDON_CATEGORIES.includes(nextCategory as AddonCategory)
    ) {
      this.invalidatePricingCache();
    }
    return saved;
  }

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const addon = await this.findOne(id);
    if (addon.code && PROTECTED_SYSTEM_ADDON_CODES.includes(addon.code)) {
      throw new BadRequestException(
        'Đây là cấu hình bảng giá cốt lõi của hệ thống nên không thể xóa. Bạn chỉ có thể chỉnh sửa giá trị.',
      );
    }
    const wasPricing = PRICING_ADDON_CATEGORIES.includes(addon.category as AddonCategory);
    await this.addonRepo.remove(addon);
    if (wasPricing) {
      this.invalidatePricingCache();
    }
    return { deleted: true, id };
  }
}
