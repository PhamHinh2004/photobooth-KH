import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Booking, BookingStatus } from './entities/booking.entity';
import { BookingFrame } from './entities/booking-frame.entity';
import { BookingAddon } from './entities/booking-addon.entity';
import { Payment, PaymentStatus, PaymentTargetType } from '../../payments/entities/payment.entity';
import { Refund, RefundStatus } from '../../payments/entities/refund.entity';
import { Addon, CUSTOMER_ADDON_CATEGORIES } from '../addons/entities/addon.entity';
import {
  AddonsService,
  BookingPricingConfig,
  DEFAULT_BOOKING_PRICING_FALLBACK,
  TravelFeeZoneConfig,
} from '../addons/addons.service';
import { Frame } from '../../photobooth/frames/entities/frame.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { SessionResult } from '../../photobooth/session-results/entities/session-result.entity';
import { DriveExport, DriveExportStatus } from '../../photobooth/drive-exports/entities/drive-export.entity';
import { Role } from '../../../core/enums/role.enum';
import { RequestLang } from '../../../core/utils/request-lang.util';
import { ConfigService } from '@nestjs/config';
import { RedisLockService } from '../../../infrastructure/redis/redis-lock.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

import { CreateBookingDto } from './dto/create-booking.dto';
import { CalculatePriceDto } from './dto/calculate-price.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { QueryBookingDto } from './dto/query-booking.dto';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto';
import { ProcessRefundDto } from './dto/process-refund.dto';
import { AddBookingFrameDto, SetBookingFramesDto } from './dto/set-booking-frames.dto';
import {
  evaluateBookingCaptureWindow,
  getBookingCaptureEarlyMinutes,
  getBookingCaptureGraceMinutes,
} from './booking-capture-window.util';
import { ZaloPayService, ZaloPayCallbackPayload } from '../../payments/providers/zalopay.service';
import { SePayService, SePayWebhookPayload } from '../../payments/providers/sepay.service';
import { PaymentGatewayService } from '../../payments/payment-gateway.service';
import {
  BankTransferInfo,
  PaymentProviderName,
} from '../../payments/providers/payment-provider.interface';

export interface PriceBreakdown {
  subtotal: number;
  hourly_rate: number;
  hourly_total: number;
  addons_total: number;
  extra_frames_count: number;
  extra_frame_price: number;
  extra_frames_total: number;
  discount_total: number;
  early_bird_applied: boolean;
  early_bird_days: number;
  early_bird_discount_pct: number;
  early_bird_discount_amount: number;
  vip_discount_amount?: number;
  vip_tier?: string;
  free_frames_limit?: number;
  travel_fee: number;
  travel_zone_code?: string | null;
  travel_zone_name?: string | null;
  travel_zone_name_en?: string | null;
  total: number;
  duration_hours: number;
  pricing_updated_at?: string;
}

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(BookingFrame)
    private readonly bookingFrameRepo: Repository<BookingFrame>,
    @InjectRepository(BookingAddon)
    private readonly bookingAddonRepo: Repository<BookingAddon>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Refund)
    private readonly refundRepo: Repository<Refund>,
    @InjectRepository(Addon)
    private readonly addonRepo: Repository<Addon>,
    @InjectRepository(Frame)
    private readonly frameRepo: Repository<Frame>,
    @InjectRepository(Account)
    private readonly accountRepo: Repository<Account>,
    @InjectRepository(SessionResult)
    private readonly sessionResultRepo: Repository<SessionResult>,
    private readonly zaloPayService: ZaloPayService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly dataSource: DataSource,
    private readonly redisLock: RedisLockService,
    @Inject(forwardRef(() => SubscriptionsService))
    private readonly subscriptionsService: SubscriptionsService,
    @Optional()
    @InjectRepository(DriveExport)
    private readonly driveExportRepo?: Repository<DriveExport>,
    @Optional()
    private readonly sePayService?: SePayService,
    @Optional()
    private readonly paymentGateway?: PaymentGatewayService,
    @Optional()
    private readonly addonsService?: AddonsService,
  ) {}

  /**
   * Lấy cấu hình bảng giá Booking động từ bảng `addon` (base_pricing + travel_fee)
   */
  async getBookingPricingConfig(): Promise<BookingPricingConfig> {
    if (this.addonsService) {
      return this.addonsService.getBookingPricingConfig();
    }
    return {
      ...DEFAULT_BOOKING_PRICING_FALLBACK,
      hourly_rate_addon_id: null,
      extra_frame_addon_id: null,
      travel_zones: [],
      updated_at: new Date().toISOString(),
    };
  }

  /**
   * Tính toán chi phí dự kiến cho lịch chụp (Pricing Engine động từ bảng addon + Ưu đãi Hạng Thành Viên Plus/Pro)
   */
  async calculatePrice(
    dto: CalculatePriceDto,
    accountId?: string | null,
  ): Promise<PriceBreakdown> {
    const startAt = new Date(dto.start_at);
    const endAt = new Date(dto.end_at);

    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new BadRequestException('Thời gian bắt đầu và kết thúc không hợp lệ');
    }

    const durationHours = Math.max(
      1,
      Math.round((endAt.getTime() - startAt.getTime()) / (3600 * 1000)),
    );

    const [pricingConfig, memberBenefits] = await Promise.all([
      this.getBookingPricingConfig(),
      this.subscriptionsService.getEffectiveBenefits(accountId),
    ]);

    const effectiveFreeFrames =
      pricingConfig.free_frames_limit + (memberBenefits.free_extra_frames || 0);

    // 1. Phí thời lượng chụp theo giờ (động từ bảng addon - BOOKING_HOURLY_RATE)
    const hourlyTotal = durationHours * pricingConfig.hourly_rate;
    let subtotal = hourlyTotal;

    // 2. Phụ phí frame nếu chọn vượt quá hạn mức miễn phí
    const frameCount = dto.frame_ids?.length || 0;
    const extraFramesCount = Math.max(0, frameCount - effectiveFreeFrames);
    const extraFramesTotal = extraFramesCount * pricingConfig.extra_frame_price;
    subtotal += extraFramesTotal;

    // 3. Phụ phí dịch vụ Add-ons khách chọn thêm từ DB (chỉ chấp nhận 5 nhóm dịch vụ khách hàng)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let addonsTotal = 0;
    if (dto.addon_ids && dto.addon_ids.length > 0) {
      const uniqueIds = Array.from(new Set(dto.addon_ids)).filter((id) => uuidRegex.test(id));
      if (uniqueIds.length > 0) {
        const addons = await this.addonRepo.findBy({
          id: In(uniqueIds),
          is_active: true,
          category: In(CUSTOMER_ADDON_CATEGORIES),
        });
        addonsTotal = addons.reduce((sum, item) => sum + (item.is_free ? 0 : Number(item.price || 0)), 0);
        subtotal += addonsTotal;
      }
    }

    // 4. Phí di chuyển theo tỉnh thành & quận huyện (động từ bảng addon - travel_fee)
    const travelMatch = this.resolveTravelFee(pricingConfig, dto.district, dto.city);
    const travelFee = travelMatch.fee;

    // 5. Ưu đãi đặt sớm (động) + Ưu đãi Hạng Thành Viên Plus/Pro
    const daysInAdvance = (startAt.getTime() - Date.now()) / (1000 * 3600 * 24);
    const earlyBirdApplied =
      pricingConfig.early_bird_enabled &&
      pricingConfig.early_bird_discount_pct > 0 &&
      daysInAdvance >= pricingConfig.early_bird_days;
    const earlyBirdDiscountAmount = earlyBirdApplied
      ? Math.round((subtotal * pricingConfig.early_bird_discount_pct) / 100)
      : 0;
    let discountTotal = earlyBirdDiscountAmount;

    let vipDiscountAmount = 0;
    if (memberBenefits.booking_discount_pct > 0) {
      vipDiscountAmount = Math.round(
        (subtotal * memberBenefits.booking_discount_pct) / 100,
      );
      discountTotal += vipDiscountAmount;
    }

    const total = Math.max(0, subtotal - discountTotal) + travelFee;

    return {
      subtotal,
      hourly_rate: pricingConfig.hourly_rate,
      hourly_total: hourlyTotal,
      addons_total: addonsTotal,
      extra_frames_count: extraFramesCount,
      extra_frame_price: pricingConfig.extra_frame_price,
      extra_frames_total: extraFramesTotal,
      discount_total: discountTotal,
      early_bird_applied: earlyBirdApplied,
      early_bird_days: pricingConfig.early_bird_days,
      early_bird_discount_pct: pricingConfig.early_bird_discount_pct,
      early_bird_discount_amount: earlyBirdDiscountAmount,
      vip_discount_amount: vipDiscountAmount,
      vip_tier: memberBenefits.tier,
      free_frames_limit: effectiveFreeFrames,
      travel_fee: travelFee,
      travel_zone_code: travelMatch.zone?.code || null,
      travel_zone_name: travelMatch.zone?.name || null,
      travel_zone_name_en: travelMatch.zone?.name_en || null,
      total,
      duration_hours: durationHours,
      pricing_updated_at: pricingConfig.updated_at,
    };
  }

  /**
   * Kiểm tra khung giờ có khả dụng hay không (kèm buffer 30 phút setup trước & dọn dẹp sau)
   */
  /**
   * Lấy danh sách các khung giờ bận và đang giữ chỗ trong một ngày (Occupied Slots)
   * Phục vụ cho giao diện Calendar hiển thị mốc giờ trống / bận / đang giữ chỗ
   */
  async getOccupiedSlots(
    dateStr: string,
    lang: RequestLang = 'vi',
  ): Promise<Array<{
    id: string;
    start_at: Date;
    end_at: Date;
    blocked_start_at: Date;
    blocked_end_at: Date;
    start_time: string;
    end_time: string;
    blocked_start_time: string;
    blocked_end_time: string;
    status: 'holding' | 'booked';
    label: string;
    expires_at?: Date;
  }>> {
    const isEn = lang === 'en';
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new BadRequestException(
        isEn
          ? 'Invalid date format (expected YYYY-MM-DD)'
          : 'Ngày cần kiểm tra không hợp lệ (định dạng YYYY-MM-DD)',
      );
    }

    // Biên ngày cố định theo giờ Việt Nam (UTC+7)
    const startOfDay = new Date(`${dateStr}T00:00:00+07:00`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999+07:00`);

    // 1. Dọn dẹp các đơn PENDING_PAYMENT quá hạn trước khi query
    const expireResult = await this.bookingRepo
      .createQueryBuilder()
      .update(Booking)
      .set({ status: BookingStatus.EXPIRED })
      .where('status = :status AND expires_at < :now', {
        status: BookingStatus.PENDING_PAYMENT,
        now: new Date(),
      })
      .execute();

    if ((expireResult.affected || 0) > 0) {
      this.emitSlotsChangedForDateStr(dateStr);
    }

    // 2. Query các đơn đang active trong ngày
    const activeBookings = await this.bookingRepo
      .createQueryBuilder('b')
      .where('b.blocked_start_at < :endOfDay AND b.blocked_end_at > :startOfDay', {
        startOfDay,
        endOfDay,
      })
      .andWhere(
        '(b.status IN (:...permanentStatuses) OR (b.status = :pendingStatus AND b.expires_at > :now))',
        {
          permanentStatuses: [BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS],
          pendingStatus: BookingStatus.PENDING_PAYMENT,
          now: new Date(),
        },
      )
      .orderBy('b.start_at', 'ASC')
      .getMany();

    const formatHHmmVN = (d: Date) => {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date(d));
      const hour = parts.find((p) => p.type === 'hour')?.value || '00';
      const minute = parts.find((p) => p.type === 'minute')?.value || '00';
      return `${hour === '24' ? '00' : hour}:${minute}`;
    };

    const clampTimeInDay = (target: Date, fallback: string) => {
      const t = new Date(target).getTime();
      if (t <= startOfDay.getTime()) return '00:00';
      if (t >= endOfDay.getTime()) return '23:59';
      return fallback;
    };

    return activeBookings.map((b) => {
      const isHolding = b.status === BookingStatus.PENDING_PAYMENT;
      const startTime = clampTimeInDay(b.start_at, formatHHmmVN(b.start_at));
      const endTime = clampTimeInDay(b.end_at, formatHHmmVN(b.end_at));
      const blockedStartTime = clampTimeInDay(b.blocked_start_at, formatHHmmVN(b.blocked_start_at));
      const blockedEndTime = clampTimeInDay(b.blocked_end_at, formatHHmmVN(b.blocked_end_at));

      return {
        id: b.id,
        start_at: b.start_at,
        end_at: b.end_at,
        blocked_start_at: b.blocked_start_at,
        blocked_end_at: b.blocked_end_at,
        start_time: startTime,
        end_time: endTime,
        blocked_start_time: blockedStartTime,
        blocked_end_time: blockedEndTime,
        status: isHolding ? 'holding' : 'booked',
        label: isHolding
          ? isEn
            ? '15-min hold'
            : 'Đang giữ chỗ trong 15p'
          : isEn
            ? 'Booked'
            : 'Đã có khách đặt',
        expires_at: isHolding ? b.expires_at : undefined,
      };
    });
  }

  async checkAvailability(
    start_at: string,
    end_at: string,
    lang: RequestLang = 'vi',
  ): Promise<{ isAvailable: boolean; message: string }> {
    const isEn = lang === 'en';
    const startAt = new Date(start_at);
    const endAt = new Date(end_at);

    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new BadRequestException(
        isEn
          ? 'Invalid start or end time'
          : 'Thời gian bắt đầu hoặc kết thúc không hợp lệ',
      );
    }

    if (startAt.getTime() < Date.now() + 2 * 3600 * 1000) {
      return {
        isAvailable: false,
        message: isEn
          ? 'Please book at least 2 hours in advance'
          : 'Vui lòng đặt lịch trước ít nhất 2 giờ so với thời điểm hiện tại',
      };
    }

    const pricingConfig = await this.getBookingPricingConfig();
    const blockedStartAt = new Date(
      startAt.getTime() - pricingConfig.setup_buffer_minutes * 60 * 1000,
    );
    const blockedEndAt = new Date(
      endAt.getTime() + pricingConfig.cleanup_buffer_minutes * 60 * 1000,
    );

    const isBusy = await this.hasOverlappingBooking(blockedStartAt, blockedEndAt);

    return {
      isAvailable: !isBusy,
      message: isBusy
        ? isEn
          ? `This time slot (including ${pricingConfig.setup_buffer_minutes}-minute pre-setup and ${pricingConfig.cleanup_buffer_minutes}-minute cleanup buffers) is already booked. Please select another slot.`
          : `Khung giờ này (kèm ${pricingConfig.setup_buffer_minutes} phút setup trước và ${pricingConfig.cleanup_buffer_minutes} phút dọn dẹp sau) đã có khách đặt. Vui lòng chọn khung giờ khác.`
        : isEn
          ? 'This time slot is completely available for booking.'
          : 'Khung giờ hoàn toàn trống và sẵn sàng phục vụ.',
    };
  }

  /**
   * Tạo đơn đặt lịch mới, giữ chỗ theo cấu hình và sinh mã thanh toán
   */
  async createBooking(
    account: Account,
    dto: CreateBookingDto,
  ): Promise<{ booking: Booking; payment_url: string; qr_code_url?: string; expires_at: Date }> {
    const startAt = new Date(dto.start_at);
    const endAt = new Date(dto.end_at);

    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new BadRequestException('Thời gian bắt đầu và kết thúc không hợp lệ');
    }

    if (startAt.getTime() < Date.now() + 2 * 3600 * 1000) {
      throw new BadRequestException('Vui lòng đặt lịch trước ít nhất 2 giờ để đội ngũ chuẩn bị thiết bị');
    }

    const pricingConfig = await this.getBookingPricingConfig();
    const blockedStartAt = new Date(
      startAt.getTime() - pricingConfig.setup_buffer_minutes * 60 * 1000,
    );
    const blockedEndAt = new Date(
      endAt.getTime() + pricingConfig.cleanup_buffer_minutes * 60 * 1000,
    );

    // Tính toán chi phí chính xác từ server (bảng giá động + ưu đãi VIP nếu có gói Plus/Pro)
    const pricing = await this.calculatePrice(
      {
        start_at: dto.start_at,
        end_at: dto.end_at,
        district: dto.district,
        city: dto.city,
        frame_ids: dto.frame_ids,
        addon_ids: dto.addon_ids,
      },
      account.id,
    );

    // Lookup danh sách Add-ons hợp lệ từ DB (chỉ lấy 5 nhóm Add-on khách chọn, tránh trộn dòng cấu hình giá)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let selectedAddons: Addon[] = [];
    if (dto.addon_ids && dto.addon_ids.length > 0) {
      const uniqueIds = Array.from(new Set(dto.addon_ids)).filter((id) => uuidRegex.test(id));
      if (uniqueIds.length > 0) {
        selectedAddons = await this.addonRepo.findBy({
          id: In(uniqueIds),
          is_active: true,
          category: In(CUSTOMER_ADDON_CATEGORIES),
        });
      }
    }

    // Kiểm tra danh sách frames nếu có chọn
    if (dto.frame_ids && dto.frame_ids.length > 0) {
      const validFrames = await this.frameRepo.findBy({ id: In(dto.frame_ids) });
      if (validFrames.length !== dto.frame_ids.length) {
        throw new BadRequestException('Một hoặc nhiều mẫu frame bạn chọn không tồn tại trên hệ thống');
      }
    }

    return await this.dataSource.transaction(async (manager) => {
      // 1. Tự động expire các đơn giữ chỗ quá hạn trước khi check
      await manager
        .createQueryBuilder()
        .update(Booking)
        .set({ status: BookingStatus.EXPIRED })
        .where('status = :status AND expires_at < :now', {
          status: BookingStatus.PENDING_PAYMENT,
          now: new Date(),
        })
        .execute();

      // 2. Chống Race Condition: Khóa pessimistic lock kiểm tra trùng lịch
      const conflict = await manager
        .createQueryBuilder(Booking, 'b')
        .setLock('pessimistic_write')
        .where('b.status IN (:...activeStatuses)', {
          activeStatuses: [
            BookingStatus.PENDING_PAYMENT,
            BookingStatus.CONFIRMED,
            BookingStatus.IN_PROGRESS,
          ],
        })
        .andWhere('(b.status != :pendingStatus OR b.expires_at > :now)', {
          pendingStatus: BookingStatus.PENDING_PAYMENT,
          now: new Date(),
        })
        .andWhere('b.blocked_start_at < :newEnd AND b.blocked_end_at > :newStart', {
          newStart: blockedStartAt,
          newEnd: blockedEndAt,
        })
        .getOne();

      if (conflict) {
        throw new ConflictException(
          `Khung giờ này (kèm thời gian setup ${pricingConfig.setup_buffer_minutes} phút & thu dọn ${pricingConfig.cleanup_buffer_minutes} phút) vừa có khách khác giữ chỗ hoặc đặt trước. Vui lòng chọn giờ khác.`,
        );
      }

      const expiresAt = new Date(Date.now() + pricingConfig.hold_duration_minutes * 60 * 1000);

      // 3. Tạo bản ghi Booking (kèm pricing_snapshot để đối soát độc lập khi bảng giá thay đổi về sau)
      const booking = manager.create(Booking, {
        account_id: account.id!,
        event_type: dto.event_type,
        add_on: dto.add_on || null,
        address: dto.address,
        start_at: startAt,
        end_at: endAt,
        blocked_start_at: blockedStartAt,
        blocked_end_at: blockedEndAt,
        contact_name: dto.contact_name,
        phone: dto.phone,
        email: dto.email,
        note: dto.note || null,
        subtotal: pricing.subtotal,
        addons_total: pricing.addons_total,
        discount_total: pricing.discount_total,
        travel_fee: pricing.travel_fee,
        total: pricing.total,
        pricing_snapshot: {
          hourly_rate: pricing.hourly_rate,
          hourly_total: pricing.hourly_total,
          duration_hours: pricing.duration_hours,
          free_frames_limit: pricing.free_frames_limit,
          extra_frames_count: pricing.extra_frames_count,
          extra_frame_price: pricing.extra_frame_price,
          extra_frames_total: pricing.extra_frames_total,
          early_bird_applied: pricing.early_bird_applied,
          early_bird_days: pricing.early_bird_days,
          early_bird_discount_pct: pricing.early_bird_discount_pct,
          early_bird_discount_amount: pricing.early_bird_discount_amount,
          vip_tier: pricing.vip_tier,
          vip_discount_amount: pricing.vip_discount_amount || 0,
          travel_zone_code: pricing.travel_zone_code || null,
          travel_zone_name: pricing.travel_zone_name || null,
          travel_fee: pricing.travel_fee,
          setup_buffer_minutes: pricingConfig.setup_buffer_minutes,
          cleanup_buffer_minutes: pricingConfig.cleanup_buffer_minutes,
          hold_duration_minutes: pricingConfig.hold_duration_minutes,
          pricing_updated_at: pricing.pricing_updated_at,
        },
        status: BookingStatus.PENDING_PAYMENT,
        expires_at: expiresAt,
      });

      const savedBooking = await manager.save(Booking, booking);

      // 4. Tạo các bản ghi BookingFrame nếu có
      if (dto.frame_ids && dto.frame_ids.length > 0) {
        const bookingFrames = dto.frame_ids.map((frameId, index) =>
          manager.create(BookingFrame, {
            booking_id: savedBooking.id,
            approved_frame_id: frameId,
            sort_order: index,
            due_at: dto.due_at ? new Date(dto.due_at) : null,
          }),
        );
        await manager.save(BookingFrame, bookingFrames);
        savedBooking.booking_frames = bookingFrames;
      }

      // 4b. Tạo các bản ghi BookingAddon (Price Snapshot)
      if (selectedAddons.length > 0) {
        const bookingAddons = selectedAddons.map((addon) =>
          manager.create(BookingAddon, {
            booking_id: savedBooking.id,
            addon_id: addon.id,
            price_at_booking: addon.is_free ? 0 : Number(addon.price || 0),
            addon_name_snapshot: addon.name,
            quantity: 1,
          }),
        );
        await manager.save(BookingAddon, bookingAddons);
        savedBooking.booking_addons = bookingAddons;
      }

      // 5. Xác định số tiền thực thu (tạm thu 1.000đ ở đợt deploy 1 nếu bật SEPAY_BOOKING_AMOUNT_OVERRIDE)
      const resolvedAmount = this.paymentGateway
        ? this.paymentGateway.resolveBookingPayableAmount(pricing.total)
        : {
            payableAmount: pricing.total,
            originalAmount: pricing.total,
            isTestOverride: false,
          };

      // 6. Tạo bản ghi Payment (Polymorphic Ledger: target_type = BOOKING)
      const payment = manager.create(Payment, {
        target_type: PaymentTargetType.BOOKING,
        account_id: account.id!,
        booking_id: savedBooking.id,
        subscription_id: null,
        amount: resolvedAmount.payableAmount,
        status: PaymentStatus.PENDING,
        payment_link_id: null,
      });
      const savedPayment = await manager.save(Payment, payment);

      // 7. Gọi Payment Provider đang kích hoạt (SePay VietQR ACB / ZaloPay) tạo mã thanh toán
      const paymentOrder = this.paymentGateway
        ? await this.paymentGateway.createOrder({
            bookingId: savedBooking.id,
            targetType: 'booking',
            amount: resolvedAmount.payableAmount,
            description: `Thanh toan Photobooth [${savedBooking.event_type}] #${savedBooking.id.slice(0, 8)}`,
            appUser: account.username || account.email || 'customer',
          })
        : await this.zaloPayService.createOrder({
            bookingId: savedBooking.id,
            targetType: 'booking',
            amount: resolvedAmount.payableAmount,
            description: `Thanh toan Photobooth [${savedBooking.event_type}] #${savedBooking.id.slice(0, 8)}`,
            appUser: account.username || account.email || 'customer',
          });

      savedPayment.payment_link_id = paymentOrder.orderCode;
      savedPayment.metadata = {
        provider: paymentOrder.provider,
        original_booking_total: resolvedAmount.originalAmount,
        payable_amount: resolvedAmount.payableAmount,
        is_test_amount_override: resolvedAmount.isTestOverride,
        bank_info: paymentOrder.bankInfo || null,
      };

      // Với SePay (chuyển khoản VietQR thật): giữ trạng thái PENDING_PAYMENT và chờ Webhook SePay xác nhận tiền về
      if (paymentOrder.provider === 'sepay') {
        await manager.save(Payment, savedPayment);
        savedBooking.payment = savedPayment;

        this.logger.log(
          `[SePay VietQR] Tạo booking chờ thanh toán: ID ${savedBooking.id}, orderCode=${paymentOrder.orderCode}, payable=${resolvedAmount.payableAmount}đ (gốc=${resolvedAmount.originalAmount}đ)`,
        );

        this.emitSlotsChangedForBooking(savedBooking);

        return {
          booking: savedBooking,
          payment_url: paymentOrder.orderUrl,
          qr_code_url: paymentOrder.qrCodeUrl,
          qr_type: paymentOrder.qrType,
          payment_provider: paymentOrder.provider,
          payment_amount: resolvedAmount.payableAmount,
          original_amount: resolvedAmount.originalAmount,
          is_test_amount_override: resolvedAmount.isTestOverride,
          order_code: paymentOrder.orderCode,
          bank_info: paymentOrder.bankInfo,
          expires_at: expiresAt,
          is_confirmed: false,
        };
      }

      // Sandbox Auto-Confirm cho ZaloPay Sandbox: Do QR Sandbox không quét được bằng app ngân hàng thật trên điện thoại
      savedPayment.status = PaymentStatus.PAID;
      savedPayment.paid_at = new Date();
      savedPayment.transaction_id = String(paymentOrder.zpTransToken || paymentOrder.orderCode);
      await manager.save(Payment, savedPayment);

      savedBooking.status = BookingStatus.CONFIRMED;
      savedBooking.confirmed_at = new Date();
      await manager.save(Booking, savedBooking);

      this.logger.log(
        `[ZaloPay Sandbox] Tạo booking & xác nhận thanh toán thành công: ID ${savedBooking.id}, appTransId: ${paymentOrder.orderCode}`,
      );

      // Phát event xác nhận và socket alert cho Admin
      this.eventEmitter.emit('booking.confirmed', {
        booking: savedBooking,
        payment: savedPayment,
      });

      this.eventEmitter.emit('admin.booking_alert', {
        type: 'BOOKING_CONFIRMED',
        booking_id: savedBooking.id,
        event_type: savedBooking.event_type,
        contact_name: savedBooking.contact_name,
        phone: savedBooking.phone,
        start_at: savedBooking.start_at,
        end_at: savedBooking.end_at,
        total: savedBooking.total,
        address: savedBooking.address,
      });

      this.emitSlotsChangedForBooking(savedBooking);

      return {
        booking: savedBooking,
        payment_url: paymentOrder.orderUrl,
        qr_code_url: paymentOrder.qrCodeUrl,
        qr_type: paymentOrder.qrType,
        payment_provider: paymentOrder.provider,
        payment_amount: resolvedAmount.payableAmount,
        original_amount: resolvedAmount.originalAmount,
        is_test_amount_override: resolvedAmount.isTestOverride,
        order_code: paymentOrder.orderCode,
        bank_info: paymentOrder.bankInfo,
        expires_at: expiresAt,
        is_confirmed: true,
      };
    });
  }

  /**
   * Tạo lại link / mã VietQR nếu khách chưa thanh toán hoặc muốn thử lại trong hạn giữ chỗ
   */
  async recreatePaymentUrl(
    bookingId: string,
    account: Account,
  ): Promise<{
    payment_url: string;
    qr_code_url?: string;
    qr_type?: 'image_url' | 'raw_text';
    payment_provider?: PaymentProviderName;
    payment_amount?: number;
    original_amount?: number;
    is_test_amount_override?: boolean;
    order_code?: string;
    bank_info?: BankTransferInfo;
    expires_at: Date;
  }> {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: { payment: true, account: true },
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (account.role !== Role.ADMIN && booking.account_id !== account.id) {
      throw new ForbiddenException('Bạn không có quyền thao tác trên đơn này');
    }

    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw new BadRequestException(`Đơn đang ở trạng thái "${booking.status}", không thể thanh toán`);
    }

    // Nếu quá hạn giữ chỗ, kiểm tra slot còn trống không để gia hạn thêm
    if (new Date(booking.expires_at).getTime() <= Date.now()) {
      const isBusy = await this.hasOverlappingBooking(
        booking.blocked_start_at,
        booking.blocked_end_at,
        booking.id,
      );
      if (isBusy) {
        booking.status = BookingStatus.EXPIRED;
        await this.bookingRepo.save(booking);
        throw new ConflictException('Đơn đã quá hạn và khung giờ này đã có khách khác đặt. Vui lòng tạo đơn mới.');
      }
      const pricingConfig = await this.getBookingPricingConfig();
      booking.expires_at = new Date(Date.now() + pricingConfig.hold_duration_minutes * 60 * 1000);
      await this.bookingRepo.save(booking);
    }

    const resolvedAmount = this.paymentGateway
      ? this.paymentGateway.resolveBookingPayableAmount(Number(booking.total))
      : {
          payableAmount: Number(booking.payment?.amount || booking.total),
          originalAmount: Number(booking.total),
          isTestOverride: false,
        };

    const paymentOrder = this.paymentGateway
      ? await this.paymentGateway.createOrder({
          bookingId: booking.id,
          targetType: 'booking',
          amount: resolvedAmount.payableAmount,
          description: `Thanh toan lai Photobooth [${booking.event_type}] #${booking.id.slice(0, 8)}`,
          appUser: account.username || account.email || 'customer',
        })
      : await this.zaloPayService.createOrder({
          bookingId: booking.id,
          targetType: 'booking',
          amount: resolvedAmount.payableAmount,
          description: `Thanh toan lai Photobooth [${booking.event_type}] #${booking.id.slice(0, 8)}`,
          appUser: account.username || account.email || 'customer',
        });

    if (booking.payment) {
      booking.payment.amount = resolvedAmount.payableAmount;
      booking.payment.payment_link_id = paymentOrder.orderCode;
      booking.payment.metadata = {
        ...(booking.payment.metadata || {}),
        provider: paymentOrder.provider,
        original_booking_total: resolvedAmount.originalAmount,
        payable_amount: resolvedAmount.payableAmount,
        is_test_amount_override: resolvedAmount.isTestOverride,
        bank_info: paymentOrder.bankInfo || null,
      };
      await this.paymentRepo.save(booking.payment);
    }

    return {
      payment_url: paymentOrder.orderUrl,
      qr_code_url: paymentOrder.qrCodeUrl,
      qr_type: paymentOrder.qrType,
      payment_provider: paymentOrder.provider,
      payment_amount: resolvedAmount.payableAmount,
      original_amount: resolvedAmount.originalAmount,
      is_test_amount_override: resolvedAmount.isTestOverride,
      order_code: paymentOrder.orderCode,
      bank_info: paymentOrder.bankInfo,
      expires_at: booking.expires_at,
    };
  }

  /**
   * Xử lý Webhook Callback gửi từ SePay (Server-to-Server - ACB VietQR)
   */
  async processSePayWebhook(
    body: SePayWebhookPayload,
    authHeader?: string,
  ): Promise<{ success: boolean; ignored?: boolean; message: string; order_code?: string }> {
    this.logger.log('[SePay Webhook] Nhận webhook biến động giao dịch từ SePay');

    if (!this.sePayService) {
      throw new BadRequestException('SePayService chưa được khởi tạo');
    }

    const verifyResult = this.sePayService.verifyAndParseWebhook(body, authHeader);
    if (verifyResult.unauthorized) {
      this.logger.warn(`[SePay Webhook] Từ chối truy cập: ${verifyResult.error}`);
      throw new UnauthorizedException(verifyResult.error || 'Invalid SePay API Key');
    }

    if (verifyResult.ignored) {
      this.logger.log(`[SePay Webhook] Bỏ qua giao dịch: ${verifyResult.error}`);
      return {
        success: true,
        ignored: true,
        message: verifyResult.error || 'Ignored transaction',
      };
    }

    if (!verifyResult.isValid || !verifyResult.data) {
      this.logger.warn(`[SePay Webhook] Payload không hợp lệ: ${verifyResult.error}`);
      return {
        success: false,
        message: verifyResult.error || 'Invalid webhook payload',
      };
    }

    const { orderCode, transactionId, amount, gateway, content, referenceCode } = verifyResult.data;
    this.logger.log(
      `[SePay Webhook] Hợp lệ: orderCode=${orderCode}, txId=${transactionId}, amount=${amount}đ, gateway=${gateway}`,
    );

    const fulfillRes = await this.fulfillVerifiedPayment({
      provider: 'sepay',
      orderCode,
      transactionId,
      amount,
      allowOverpayment: true,
      extraMetadata: {
        sepay_gateway: gateway,
        sepay_content: content,
        sepay_reference_code: referenceCode,
        received_amount: amount,
      },
    });

    return {
      success: fulfillRes.return_code === 1 || fulfillRes.return_code === 0,
      message: fulfillRes.return_message,
      order_code: orderCode,
    };
  }

  /**
   * Xử lý Webhook Callback gửi từ ZaloPay (Server-to-Server)
   * Theo chuẩn ZaloPay v2, ZaloPay POST payload: { data: string, mac: string, type?: number }
   * Hệ thống phản hồi: { return_code: 1, return_message: "success" } (hoặc return_code: -1 nếu lỗi MAC)
   */
  async processZaloPayCallback(body: ZaloPayCallbackPayload): Promise<{ return_code: number; return_message: string }> {
    this.logger.log(`[ZaloPay Callback] Nhận webhook callback từ ZaloPay`);

    // 1. Kiểm tra chữ ký bảo mật HMAC-SHA256 với key2
    const verifyResult = this.zaloPayService.verifyCallback(body);
    if (!verifyResult.isValid || !verifyResult.data) {
      this.logger.warn(`[ZaloPay Callback] Xác thực chữ ký thất bại: ${verifyResult.error}`);
      return { return_code: -1, return_message: verifyResult.error || 'mac not equal' };
    }

    const { app_trans_id, amount, zp_trans_id } = verifyResult.data;
    this.logger.log(`[ZaloPay Callback] Dữ liệu hợp lệ: app_trans_id=${app_trans_id}, zp_trans_id=${zp_trans_id}, amount=${amount}`);

    return this.fulfillVerifiedPayment({
      provider: 'zalopay',
      orderCode: app_trans_id,
      transactionId: String(zp_trans_id),
      amount,
      allowOverpayment: false,
    });
  }

  /**
   * Luồng hậu xử lý thanh toán dùng chung cho mọi Payment Provider (SePay / ZaloPay):
   * - Redis Distributed Lock chống webhook retry đồng thời
   * - Kiểm tra trùng mã giao dịch ngân hàng (transaction_id)
   * - Đối chiếu số tiền & định tuyến đa hình (SUBSCRIPTION vs BOOKING)
   */
  private async fulfillVerifiedPayment(params: {
    provider: PaymentProviderName;
    orderCode: string;
    transactionId: string;
    amount: number;
    allowOverpayment?: boolean;
    extraMetadata?: Record<string, any>;
  }): Promise<{ return_code: number; return_message: string }> {
    const { provider, orderCode, transactionId, amount, allowOverpayment = false, extraMetadata } = params;
    const providerTag = provider === 'sepay' ? 'SePay' : 'ZaloPay';

    // 1. Bảo vệ chiều Webhook bằng Redis Distributed Lock chống bão retry đồng thời
    const webhookLockKey = `lock:payment:webhook:${orderCode}`;
    const lockToken = await this.redisLock.acquireLock(webhookLockKey, 10000);
    if (!lockToken) {
      this.logger.warn(`[${providerTag} Callback] orderCode=${orderCode} đang được một tiến trình khác xử lý đồng thời`);
      return { return_code: 0, return_message: 'webhook processing in progress' };
    }

    try {
      // 2. Chống tái sử dụng cùng 1 mã giao dịch ngân hàng cho đơn khác
      const existingTx = await this.paymentRepo.findOne({
        where: { transaction_id: transactionId },
      });
      if (existingTx && existingTx.payment_link_id !== orderCode) {
        this.logger.warn(
          `[${providerTag} Callback] Mã giao dịch ${transactionId} đã được sử dụng cho payment=${existingTx.id}`,
        );
        return { return_code: 1, return_message: 'transaction already processed' };
      }

      // 3. Tìm bản ghi Payment đa hình theo payment_link_id (orderCode)
      const payment = await this.paymentRepo.findOne({
        where: { payment_link_id: orderCode },
        relations: {
          booking: { account: true },
          subscription: { plan: true, account: true },
        },
      });

      if (!payment) {
        this.logger.warn(`[${providerTag} Callback] Không tìm thấy giao dịch với orderCode=${orderCode}`);
        return { return_code: 0, return_message: 'order not found' };
      }

      // 4. Kiểm tra số tiền giao dịch
      const expectedAmount = Math.round(Number(payment.amount));
      const receivedAmount = Math.round(amount);
      const isAmountMismatch = allowOverpayment
        ? receivedAmount < expectedAmount
        : receivedAmount !== expectedAmount;

      if (isAmountMismatch) {
        this.logger.warn(
          `[${providerTag} Callback] Lệch số tiền cho ${orderCode}. Nhận: ${receivedAmount}đ, Kỳ vọng: ${expectedAmount}đ`,
        );
        return { return_code: 2, return_message: 'amount not match' };
      }

      if (extraMetadata) {
        payment.metadata = {
          ...(payment.metadata || {}),
          provider,
          ...extraMetadata,
          ...(receivedAmount > expectedAmount
            ? { overpaid_amount: receivedAmount - expectedAmount }
            : {}),
        };
      }

      // 5. Định tuyến hậu xử lý theo Chiến lược Đa hình (Strategy Router: SUBSCRIPTION vs BOOKING)
      if (payment.target_type === PaymentTargetType.SUBSCRIPTION) {
        if (extraMetadata) {
          await this.paymentRepo.save(payment);
        }
        await this.subscriptionsService.fulfillSubscriptionPayment(payment.id, transactionId);
        this.logger.log(
          `[${providerTag} Callback] Đã kích hoạt Gói thuê bao cho payment=${payment.id} thành công!`,
        );
        return { return_code: 1, return_message: 'success' };
      }

      if (!payment.booking) {
        this.logger.warn(`[${providerTag} Callback] Bản ghi booking bị thiếu cho orderCode=${orderCode}`);
        return { return_code: 0, return_message: 'booking not found' };
      }

      // 6. Idempotency Check cho Booking
      if (payment.status === PaymentStatus.PAID && payment.booking.status === BookingStatus.CONFIRMED) {
        this.logger.log(`[${providerTag} Callback] Đơn hàng ${payment.booking.id} đã được xác nhận trước đó (Idempotent)`);
        return { return_code: 1, return_message: 'success' };
      }

      const booking = payment.booking;

      // 7. Cập nhật trạng thái Payment & Booking
      payment.status = PaymentStatus.PAID;
      payment.paid_at = new Date();
      payment.transaction_id = transactionId;

      const isHoldExpired = new Date(booking.expires_at).getTime() < Date.now();
      let hasConflict = false;

      if (isHoldExpired) {
        hasConflict = await this.hasOverlappingBooking(
          booking.blocked_start_at,
          booking.blocked_end_at,
          booking.id,
        );
      }

      if (!hasConflict) {
        booking.status = BookingStatus.CONFIRMED;
        booking.confirmed_at = new Date();

        await this.paymentRepo.save(payment);
        await this.bookingRepo.save(booking);
        this.emitSlotsChangedForBooking(booking);

        this.eventEmitter.emit('booking.confirmed', { booking, payment });

        this.eventEmitter.emit('admin.booking_alert', {
          type: 'BOOKING_CONFIRMED',
          booking_id: booking.id,
          event_type: booking.event_type,
          contact_name: booking.contact_name,
          phone: booking.phone,
          start_at: booking.start_at,
          end_at: booking.end_at,
          total: booking.total,
          address: booking.address,
        });

        this.logger.log(`[${providerTag} Callback] Booking ${booking.id} đã được CONFIRMED thành công qua ${providerTag}!`);
      } else {
        booking.status = BookingStatus.CANCELLED;
        booking.cancel_reason = `Thanh toán ${providerTag} trễ khi slot lịch đã có khách khác đặt. Đã tạo yêu cầu hoàn tiền.`;
        booking.cancelled_at = new Date();

        await this.paymentRepo.save(payment);
        await this.bookingRepo.save(booking);
        this.emitSlotsChangedForBooking(booking);

        const refund = this.refundRepo.create({
          booking_id: booking.id,
          payment_id: payment.id,
          amount: payment.amount,
          reason: `Slot conflict on late ${providerTag} payment`,
          status: RefundStatus.PENDING,
        });
        await this.refundRepo.save(refund);

        this.eventEmitter.emit('admin.booking_alert', {
          type: 'BOOKING_CONFLICT_REFUND',
          booking_id: booking.id,
          message: `Khách thanh toán ${providerTag} trễ và khung giờ đã bị trùng. Vui lòng hoàn tiền!`,
        });

        this.logger.warn(`[${providerTag} Callback] Booking ${booking.id} conflict do thanh toán trễ. Đã tạo yêu cầu hoàn tiền.`);
      }

      return { return_code: 1, return_message: 'success' };
    } finally {
      await this.redisLock.releaseLock(webhookLockKey, lockToken);
    }
  }

  /**
   * Giả lập Webhook ZaloPay thành công cho đơn Gói Thuê Bao (Sandbox Test / Demo)
   */
  async simulateZaloPaySubscriptionSuccess(subscriptionId: string) {
    const payment = await this.paymentRepo.findOne({
      where: {
        subscription_id: subscriptionId,
        target_type: PaymentTargetType.SUBSCRIPTION,
      },
      relations: { subscription: { plan: true } },
    });

    if (!payment) {
      throw new NotFoundException(
        'Không tìm thấy giao dịch thanh toán cho đơn gói thuê bao này',
      );
    }

    const appTransId =
      payment.payment_link_id ||
      `261115_sub${subscriptionId.replace(/-/g, '').slice(0, 8)}_simu`;

    if (!payment.payment_link_id) {
      payment.payment_link_id = appTransId;
      await this.paymentRepo.save(payment);
    }

    const payload = this.zaloPayService.createSimulatePayload(
      appTransId,
      Number(payment.amount),
    );

    const cbResult = await this.processZaloPayCallback(payload);

    return {
      success: cbResult.return_code === 1,
      return_code: cbResult.return_code,
      return_message: cbResult.return_message,
      message: 'Mô phỏng Webhook ZaloPay kích hoạt Gói Thuê Bao thành công!',
      subscription_id: subscriptionId,
    };
  }

  /**
   * Giả lập thanh toán thành công trong môi trường Sandbox (Dành cho Developer/Admin Test)
   * Tự động sinh Callback chuẩn ZaloPay v2 kèm chữ ký HMAC SHA-256 (key2) và kích hoạt xác nhận đơn
   */
  async simulateZaloPaySuccess(bookingId: string) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: { payment: true, account: true },
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (!booking.payment) {
      throw new NotFoundException('Không tìm thấy thông tin thanh toán của đơn');
    }

    if (booking.payment.status === PaymentStatus.PAID) {
      return {
        success: true,
        message: 'Đơn hàng đã được xác nhận thanh toán trước đó',
        booking,
      };
    }

    const appTransId =
      booking.payment.payment_link_id ||
      `261114_${booking.id.replace(/-/g, '').slice(0, 8)}_simu`;

    if (!booking.payment.payment_link_id) {
      booking.payment.payment_link_id = appTransId;
      await this.paymentRepo.save(booking.payment);
    }

    const payload = this.zaloPayService.createSimulatePayload(
      appTransId,
      Number(booking.payment.amount),
    );

    const cbResult = await this.processZaloPayCallback(payload);

    const updatedBooking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: { payment: true, account: true, booking_frames: true },
    });

    return {
      success: cbResult.return_code === 1,
      message: 'Mô phỏng thanh toán ZaloPay Sandbox thành công!',
      booking: updatedBooking,
    };
  }

  /**
   * Khách hàng hủy lịch chụp
   */
  async cancelBooking(bookingId: string, account: Account, dto: CancelBookingDto): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: { payment: true, account: true },
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (account.role !== Role.ADMIN && booking.account_id !== account.id) {
      throw new ForbiddenException('Bạn không có quyền hủy lịch này');
    }

    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.COMPLETED ||
      booking.status === BookingStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(`Không thể hủy lịch khi đang ở trạng thái "${booking.status}"`);
    }

    const prevStatus = booking.status;

    if (prevStatus === BookingStatus.PENDING_PAYMENT) {
      booking.status = BookingStatus.CANCELLED;
      booking.cancelled_at = new Date();
      booking.cancel_reason = `Khách hủy đơn chưa thanh toán: ${dto.reason}`;
      if (booking.payment) {
        booking.payment.status = PaymentStatus.CANCELLED;
        await this.paymentRepo.save(booking.payment);
      }
      const saved = await this.bookingRepo.save(booking);
      this.emitSlotsChangedForBooking(saved);
      return saved;
    }

    // Đơn đã CONFIRMED -> Tính tỷ lệ hoàn tiền theo chính sách ngày
    const eventTime = new Date(booking.start_at).getTime();
    const daysUntilEvent = (eventTime - Date.now()) / (1000 * 3600 * 24);

    let refundPercent = 0;
    if (daysUntilEvent >= 7) {
      refundPercent = 100;
    } else if (daysUntilEvent >= 3) {
      refundPercent = 50;
    } else {
      refundPercent = 0;
    }

    booking.status = BookingStatus.CANCELLED;
    booking.cancelled_at = new Date();
    booking.cancel_reason = dto.reason;
    await this.bookingRepo.save(booking);
    this.emitSlotsChangedForBooking(booking);

    // Nếu đủ điều kiện hoàn tiền thì tạo bản ghi Refund
    if (refundPercent > 0 && booking.payment) {
      const refundAmount = Math.round((Number(booking.payment.amount) * refundPercent) / 100);
      const refund = this.refundRepo.create({
        booking_id: booking.id,
        payment_id: booking.payment.id,
        amount: refundAmount,
        reason: `Khách hủy đơn trước ${Math.floor(daysUntilEvent)} ngày: ${dto.reason} (Hoàn ${refundPercent}%)`,
        status: RefundStatus.PENDING,
      });
      await this.refundRepo.save(refund);
    }

    this.eventEmitter.emit('booking.cancelled', {
      booking,
      refundPercent,
      reason: dto.reason,
    });

    this.eventEmitter.emit('admin.booking_alert', {
      type: 'BOOKING_CANCELLED',
      booking_id: booking.id,
      message: `Khách hủy đơn ${booking.id.slice(0, 8)}. Tỷ lệ hoàn tiền: ${refundPercent}%`,
    });

    return booking;
  }

  /**
   * Admin: Cập nhật trạng thái sự kiện hoặc đánh dấu bàn giao album
   */
  async updateStatusByAdmin(
    bookingId: string,
    adminAccount: Account,
    dto: UpdateBookingStatusDto,
  ): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: { account: true, payment: true },
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    const earlyMinutes = getBookingCaptureEarlyMinutes(
      this.configService?.get?.('BOOKING_CAPTURE_EARLY_MINUTES'),
    );
    const graceMinutes = getBookingCaptureGraceMinutes(
      this.configService?.get?.('BOOKING_CAPTURE_GRACE_MINUTES'),
    );
    const captureWindow = evaluateBookingCaptureWindow(
      booking,
      new Date(),
      earlyMinutes,
      graceMinutes,
    );

    if (
      dto.album_delivered === true ||
      dto.status === BookingStatus.IN_PROGRESS ||
      dto.status === BookingStatus.COMPLETED
    ) {
      if (
        booking.status === BookingStatus.PENDING_PAYMENT ||
        booking.status === BookingStatus.CANCELLED ||
        booking.status === BookingStatus.EXPIRED
      ) {
        throw new BadRequestException(
          `Không thể cập nhật tiến độ hoặc bàn giao Album cho đơn ở trạng thái "${booking.status}"`,
        );
      }

      if (captureWindow.isBeforeWindow) {
        throw new BadRequestException(
          `Chưa đến giờ diễn ra sự kiện (mở trước ${earlyMinutes} phút lúc ${new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            minute: '2-digit',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour12: false,
          }).format(captureWindow.opensAt)}), chưa thể bàn giao Album hoặc hoàn tất đơn.`,
        );
      }
    }

    if (dto.status) {
      booking.status = dto.status;
    }

    if (dto.album_delivered === true) {
      booking.album_delivered_at = booking.album_delivered_at || new Date();
    }

    if (dto.note) {
      booking.note = booking.note ? `${booking.note} | ${dto.note}` : dto.note;
    }

    await this.bookingRepo.save(booking);
    this.emitSlotsChangedForBooking(booking);

    if (dto.album_delivered === true && dto.auto_export_drive !== false) {
      const sessionsCount = await this.sessionResultRepo.count({
        where: { booking_id: booking.id },
      });
      if (sessionsCount > 0) {
        this.eventEmitter.emit('booking.album_delivered', {
          bookingId: booking.id,
          adminId: adminAccount.id,
          shareMode: dto.share_mode,
        });
      }
    }

    this.logger.log(`Admin ${adminAccount.id} cập nhật booking ${booking.id}`);

    const [enriched] = await this.attachDriveMetadata([booking]);
    return enriched;
  }

  /**
   * Admin: Xử lý yêu cầu hoàn tiền (Processed hoặc Rejected)
   */
  async processRefundByAdmin(
    refundId: string,
    adminAccount: Account,
    dto: ProcessRefundDto,
  ): Promise<Refund> {
    const refund = await this.refundRepo.findOne({
      where: { id: refundId },
      relations: { payment: true, booking: true },
    });

    if (!refund) {
      throw new NotFoundException('Không tìm thấy yêu cầu hoàn tiền');
    }

    if (refund.status !== RefundStatus.PENDING) {
      throw new BadRequestException(`Yêu cầu hoàn tiền đã ở trạng thái "${refund.status}"`);
    }

    refund.status = dto.status;
    refund.processed_by = adminAccount.id || null;
    refund.processed_at = new Date();
    refund.note = dto.note || null;

    if (dto.status === RefundStatus.PROCESSED && refund.payment) {
      refund.payment.status = PaymentStatus.REFUNDED;
      await this.paymentRepo.save(refund.payment);

      this.eventEmitter.emit('booking.refunded', {
        booking: refund.booking,
        refund,
      });
    }

    await this.refundRepo.save(refund);
    this.logger.log(`Admin ${adminAccount.id} xử lý hoàn tiền ${refund.id} -> ${dto.status}`);

    return refund;
  }

  /**
   * Lấy chi tiết đơn đặt lịch
   */
  async getBookingDetail(bookingId: string, account: Account): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: {
        account: true,
        booking_frames: {
          approved_frame: true,
        },
        booking_addons: {
          addon: true,
        },
        payment: true,
        refund: true,
      },
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (account.role !== Role.ADMIN && booking.account_id !== account.id) {
      throw new ForbiddenException('Bạn không có quyền xem thông tin đặt lịch này');
    }

    if (Array.isArray(booking.booking_frames)) {
      booking.booking_frames.sort((a, b) => {
        const orderDiff = (a.sort_order ?? 0) - (b.sort_order ?? 0);
        if (orderDiff !== 0) return orderDiff;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });
    }

    const [enriched] = await this.attachDriveMetadata([booking]);
    return enriched;
  }

  /**
   * Admin: Thay thế danh sách frame gắn cho một ca booking (không thay đổi giá đơn đã chốt)
   */
  async setBookingFramesByAdmin(
    bookingId: string,
    adminAccount: Account,
    dto: SetBookingFramesDto,
  ): Promise<Booking> {
    const uniqueFrameIds = Array.from(new Set(dto.frame_ids || []));

    await this.dataSource.transaction(async (manager) => {
      const booking = await manager.findOne(Booking, { where: { id: bookingId } });
      if (!booking) {
        throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
      }

      if (
        booking.status === BookingStatus.CANCELLED ||
        booking.status === BookingStatus.EXPIRED
      ) {
        throw new BadRequestException(
          `Không thể cấu hình frame cho đơn đặt lịch đang ở trạng thái "${booking.status}"`,
        );
      }

      if (uniqueFrameIds.length > 0) {
        const foundFrames = await manager.findBy(Frame, { id: In(uniqueFrameIds) });
        if (foundFrames.length !== uniqueFrameIds.length) {
          throw new BadRequestException('Một hoặc nhiều mẫu frame không tồn tại trên hệ thống');
        }
      }

      await manager.delete(BookingFrame, { booking_id: booking.id });

      if (uniqueFrameIds.length > 0) {
        const dueAt = dto.due_at ? new Date(dto.due_at) : null;
        const rows = uniqueFrameIds.map((frameId, index) =>
          manager.create(BookingFrame, {
            booking_id: booking.id,
            approved_frame_id: frameId,
            sort_order: index,
            due_at: dueAt,
          }),
        );
        await manager.save(BookingFrame, rows);
      }
    });

    this.logger.log(
      `Admin ${adminAccount.id} cập nhật ${uniqueFrameIds.length} frame cho booking ${bookingId}`,
    );

    return this.getBookingDetail(bookingId, adminAccount);
  }

  /**
   * Admin: Gắn thêm 1 frame vào ca booking (chống trùng lặp)
   */
  async addBookingFrameByAdmin(
    bookingId: string,
    adminAccount: Account,
    dto: AddBookingFrameDto,
  ): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.EXPIRED
    ) {
      throw new BadRequestException(
        `Không thể gắn frame cho đơn đặt lịch đang ở trạng thái "${booking.status}"`,
      );
    }

    const frame = await this.frameRepo.findOne({ where: { id: dto.frame_id } });
    if (!frame) {
      throw new NotFoundException('Không tìm thấy mẫu frame yêu cầu');
    }

    const existing = await this.bookingFrameRepo.findOne({
      where: { booking_id: bookingId, approved_frame_id: dto.frame_id },
    });

    if (existing) {
      if (dto.due_at) {
        existing.due_at = new Date(dto.due_at);
        await this.bookingFrameRepo.save(existing);
      }
      return this.getBookingDetail(bookingId, adminAccount);
    }

    const existingFrames = await this.bookingFrameRepo.find({
      where: { booking_id: bookingId },
      order: { sort_order: 'DESC' },
      take: 1,
    });
    const nextOrder = existingFrames.length > 0 ? (existingFrames[0].sort_order ?? 0) + 1 : 0;

    const record = this.bookingFrameRepo.create({
      booking_id: bookingId,
      approved_frame_id: dto.frame_id,
      sort_order: nextOrder,
      due_at: dto.due_at ? new Date(dto.due_at) : null,
    });
    await this.bookingFrameRepo.save(record);

    this.logger.log(`Admin ${adminAccount.id} gắn frame ${dto.frame_id} vào booking ${bookingId}`);
    return this.getBookingDetail(bookingId, adminAccount);
  }

  /**
   * Admin: Gỡ 1 frame khỏi ca booking (nhận booking_frame.id hoặc frame_id)
   */
  async removeBookingFrameByAdmin(
    bookingId: string,
    frameOrRecordId: string,
    adminAccount: Account,
  ): Promise<Booking> {
    const booking = await this.bookingRepo.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.EXPIRED
    ) {
      throw new BadRequestException(
        `Không thể gỡ frame cho đơn đặt lịch đang ở trạng thái "${booking.status}"`,
      );
    }

    const target = await this.bookingFrameRepo.findOne({
      where: [
        { booking_id: bookingId, approved_frame_id: frameOrRecordId },
        { booking_id: bookingId, id: frameOrRecordId },
      ],
    });

    if (!target) {
      throw new NotFoundException('Frame này chưa được gắn vào đơn đặt lịch');
    }

    await this.bookingFrameRepo.remove(target);
    this.logger.log(`Admin ${adminAccount.id} gỡ frame ${frameOrRecordId} khỏi booking ${bookingId}`);
    return this.getBookingDetail(bookingId, adminAccount);
  }

  /**
   * Admin: Lấy cấu hình màn hình Booth cho một booking (thông tin đơn, danh sách frame đầy đủ, trạng thái sẵn sàng chụp)
   */
  async getBookingBooth(bookingId: string, adminAccount: Account) {
    const booking = await this.getBookingDetail(bookingId, adminAccount);

    const frames = (booking.booking_frames || [])
      .map((bf) => bf.approved_frame)
      .filter((f): f is Frame => Boolean(f));

    const earlyMinutes = getBookingCaptureEarlyMinutes(
      this.configService?.get?.('BOOKING_CAPTURE_EARLY_MINUTES'),
    );
    const graceMinutes = getBookingCaptureGraceMinutes(
      this.configService?.get?.('BOOKING_CAPTURE_GRACE_MINUTES'),
    );
    const captureWindow = evaluateBookingCaptureWindow(
      booking,
      new Date(),
      earlyMinutes,
      graceMinutes,
    );

    let canCapture = true;
    let captureBlockedReason: string | null = null;

    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.IN_PROGRESS
    ) {
      canCapture = false;
      captureBlockedReason =
        booking.status === BookingStatus.PENDING_PAYMENT
          ? 'Đơn đặt lịch chưa hoàn tất thanh toán.'
          : booking.status === BookingStatus.COMPLETED
            ? 'Ca chụp cho đơn đặt lịch này đã hoàn thành.'
            : 'Đơn đặt lịch đã bị hủy hoặc quá hạn, không thể mở Booth chụp.';
    } else if (!captureWindow.isWithinWindow) {
      canCapture = false;
      captureBlockedReason = captureWindow.reason;
    } else if (frames.length === 0) {
      canCapture = false;
      captureBlockedReason = 'Vui lòng gắn ít nhất 1 frame vào booking trước khi chụp.';
    }

    const [totalSessions, latestSession] = await Promise.all([
      this.sessionResultRepo.count({ where: { booking_id: booking.id } }),
      this.sessionResultRepo.findOne({
        where: { booking_id: booking.id },
        order: { created_at: 'DESC' },
      }),
    ]);

    return {
      booking,
      frames,
      can_capture: canCapture,
      capture_blocked_reason: captureBlockedReason,
      capture_window: {
        opens_at: captureWindow.opensAt.toISOString(),
        closes_at: captureWindow.closesAt.toISOString(),
        early_minutes: captureWindow.earlyMinutes,
        grace_minutes: captureWindow.graceAfterEndMinutes,
        is_before_window: captureWindow.isBeforeWindow,
        is_after_window: captureWindow.isAfterWindow,
        is_within_window: captureWindow.isWithinWindow,
        ms_until_open: captureWindow.msUntilOpen,
      },
      stats: {
        frame_count: frames.length,
        total_sessions: totalSessions,
        last_captured_at: latestSession?.created_at ?? null,
      },
    };
  }

  /**
   * Admin: Kích hoạt bắt đầu ca chụp Booth cho booking (chuyển CONFIRMED -> IN_PROGRESS)
   */
  async startBookingBooth(bookingId: string, adminAccount: Account) {
    const booking = await this.bookingRepo.findOne({
      where: { id: bookingId },
      relations: { booking_frames: { approved_frame: true } },
    });

    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    if (
      booking.status !== BookingStatus.CONFIRMED &&
      booking.status !== BookingStatus.IN_PROGRESS
    ) {
      throw new BadRequestException(
        `Chỉ có thể mở Booth cho đơn đã xác nhận hoặc đang thực hiện (hiện tại: ${booking.status})`,
      );
    }

    const earlyMinutes = getBookingCaptureEarlyMinutes(
      this.configService?.get?.('BOOKING_CAPTURE_EARLY_MINUTES'),
    );
    const graceMinutes = getBookingCaptureGraceMinutes(
      this.configService?.get?.('BOOKING_CAPTURE_GRACE_MINUTES'),
    );
    const captureWindow = evaluateBookingCaptureWindow(
      booking,
      new Date(),
      earlyMinutes,
      graceMinutes,
    );
    if (!captureWindow.isWithinWindow) {
      throw new BadRequestException(
        captureWindow.reason || 'Hiện chưa trong khung giờ được phép mở Booth cho đơn này',
      );
    }

    const validFrames = (booking.booking_frames || []).filter((bf) => Boolean(bf.approved_frame));
    if (validFrames.length === 0) {
      throw new BadRequestException(
        'Vui lòng gắn ít nhất 1 frame vào booking trước khi bắt đầu chụp ảnh',
      );
    }

    if (booking.status === BookingStatus.CONFIRMED) {
      booking.status = BookingStatus.IN_PROGRESS;
      await this.bookingRepo.save(booking);
      this.emitSlotsChangedForBooking(booking);
      this.logger.log(`Admin ${adminAccount.id} chuyển booking ${booking.id} sang IN_PROGRESS để mở Booth`);
    }

    return this.getBookingBooth(bookingId, adminAccount);
  }

  /**
   * Admin: Lấy danh sách toàn bộ lượt chụp thuộc một ca booking
   */
  async getBookingSessionsForAdmin(bookingId: string) {
    const booking = await this.bookingRepo.findOne({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException('Không tìm thấy thông tin đặt lịch');
    }

    const sessions = await this.sessionResultRepo.find({
      where: { booking_id: bookingId },
      relations: {
        photo: { frame: true },
        recording: true,
        gif: true,
        account: true,
      },
      order: { created_at: 'DESC' },
    });

    const summary = {
      total_sessions: sessions.length,
      total_photos: sessions.filter((s) => Boolean(s.photo?.processed_file_url)).length,
      total_recordings: sessions.filter((s) => Boolean(s.recording?.file_url)).length,
      total_gifs: sessions.filter((s) => Boolean(s.gif?.image_url)).length,
    };

    return {
      booking_id: bookingId,
      summary,
      data: sessions,
    };
  }

  /**
   * Khách hàng: Lấy danh sách booking của chính mình
   */
  async getMyBookings(account: Account, query: QueryBookingDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const qb = this.bookingRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.booking_frames', 'bf')
      .leftJoinAndSelect('bf.approved_frame', 'f')
      .leftJoinAndSelect('b.booking_addons', 'ba')
      .leftJoinAndSelect('ba.addon', 'ad')
      .leftJoinAndSelect('b.payment', 'p')
      .leftJoinAndSelect('b.refund', 'r')
      .where('b.account_id = :accountId', { accountId: account.id });

    if (query.status) {
      qb.andWhere('b.status = :status', { status: query.status });
    }

    qb.orderBy('b.created_at', 'DESC')
      .addOrderBy('bf.sort_order', 'ASC')
      .addOrderBy('bf.created_at', 'ASC')
      .skip(skip)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const enrichedItems = await this.attachDriveMetadata(items);

    return {
      data: enrichedItems,
      meta: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Lấy toàn bộ danh sách đặt lịch với bộ lọc tìm kiếm
   */
  async getAllBookingsForAdmin(query: QueryBookingDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const skip = (page - 1) * limit;

    const qb = this.bookingRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.account', 'acc')
      .leftJoinAndSelect('b.booking_frames', 'bf')
      .leftJoinAndSelect('bf.approved_frame', 'f')
      .leftJoinAndSelect('b.booking_addons', 'ba')
      .leftJoinAndSelect('ba.addon', 'ad')
      .leftJoinAndSelect('b.payment', 'p')
      .leftJoinAndSelect('b.refund', 'r');

    if (query.status) {
      qb.andWhere('b.status = :status', { status: query.status });
    }

    if (query.search) {
      qb.andWhere(
        '(b.contact_name ILIKE :search OR b.phone ILIKE :search OR b.address ILIKE :search OR b.event_type ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.from_date) {
      qb.andWhere('b.start_at >= :fromDate', { fromDate: new Date(query.from_date) });
    }

    if (query.to_date) {
      qb.andWhere('b.end_at <= :toDate', { toDate: new Date(query.to_date) });
    }

    qb.orderBy('b.created_at', 'DESC')
      .addOrderBy('bf.sort_order', 'ASC')
      .addOrderBy('bf.created_at', 'ASC')
      .skip(skip)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    const enrichedItems = await this.attachDriveMetadata(items);

    return {
      data: enrichedItems,
      meta: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Helper: Gắn thông tin Google Drive Export và số lượt chụp vào danh sách Booking
   */
  private async attachDriveMetadata<T extends Booking>(
    bookings: T[],
  ): Promise<Array<T & { drive_export?: any; sessions_count?: number }>> {
    if (!bookings || bookings.length === 0) return bookings;
    if (!this.driveExportRepo || typeof this.sessionResultRepo?.createQueryBuilder !== 'function') {
      return bookings;
    }

    const bookingIds = bookings.map((b) => b.id).filter(Boolean);
    if (bookingIds.length === 0) return bookings;

    try {
      const [exportsList, sessionCountsRaw] = await Promise.all([
        this.driveExportRepo.find({
          where: { source_type: 'booking', source_id: In(bookingIds) },
        }),
        this.sessionResultRepo
          .createQueryBuilder('sr')
          .select('sr.booking_id', 'booking_id')
          .addSelect('COUNT(*)', 'count')
          .where('sr.booking_id IN (:...bookingIds)', { bookingIds })
          .groupBy('sr.booking_id')
          .getRawMany<{ booking_id: string; count: string }>(),
      ]);

      const exportMap = new Map(exportsList.map((ex) => [ex.source_id, ex]));
      const countMap = new Map(
        sessionCountsRaw.map((row) => [row.booking_id, Number(row.count || 0)]),
      );

      return bookings.map((b) => {
        const rec = exportMap.get(b.id);
        const isDoneAndAvailable = Boolean(
          rec && rec.status === DriveExportStatus.DONE && !rec.deleted_at,
        );
        return Object.assign(b, {
          sessions_count: countMap.get(b.id) || 0,
          drive_export: rec
            ? {
                id: rec.id,
                sourceType: rec.source_type,
                sourceId: rec.source_id,
                status: rec.status,
                shareMode: rec.share_mode,
                sharedEmails: rec.shared_emails ?? [],
                unsharedEmails: rec.unshared_emails ?? [],
                driveFolderUrl: isDoneAndAvailable ? rec.drive_folder_url : null,
                totalFiles: rec.total_files,
                uploadedFiles: rec.uploaded_files,
                error: rec.error,
                expiresAt: rec.expires_at,
                deletedAt: rec.deleted_at,
                createdAt: rec.created_at,
                finishedAt: rec.finished_at,
              }
            : null,
        });
      });
    } catch {
      return bookings;
    }
  }

  /**
   * Admin: Thống kê số lượng booking theo từng trạng thái
   */
  async getAdminBookingStats() {
    const raw = await this.bookingRepo
      .createQueryBuilder('b')
      .select('b.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('b.status')
      .getRawMany<{ status: BookingStatus; count: string }>();

    const byStatus: Record<string, number> = {};
    let total = 0;
    for (const row of raw) {
      const c = Number(row.count || 0);
      byStatus[row.status] = c;
      total += c;
    }

    return {
      total,
      pending_payment: byStatus[BookingStatus.PENDING_PAYMENT] || 0,
      confirmed: byStatus[BookingStatus.CONFIRMED] || 0,
      in_progress: byStatus[BookingStatus.IN_PROGRESS] || 0,
      completed: byStatus[BookingStatus.COMPLETED] || 0,
      cancelled: byStatus[BookingStatus.CANCELLED] || 0,
      expired: byStatus[BookingStatus.EXPIRED] || 0,
    };
  }

  /**
   * Admin: Danh sách toàn bộ giao dịch thanh toán (Transactions) kèm lọc & tổng hợp
   */
  async getAllTransactionsForAdmin(query: {
    page?: number;
    limit?: number;
    status?: PaymentStatus;
    target_type?: PaymentTargetType;
    search?: string;
    from_date?: string;
    to_date?: string;
  }) {
    const page = Number(query.page ?? 1);
    const limit = Number(query.limit ?? 15);
    const skip = (page - 1) * limit;

    const qb = this.paymentRepo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.account', 'payAcc')
      .leftJoinAndSelect('p.booking', 'b')
      .leftJoinAndSelect('b.account', 'acc')
      .leftJoinAndSelect('b.refund', 'r')
      .leftJoinAndSelect('p.subscription', 'sub')
      .leftJoinAndSelect('sub.plan', 'subPlan');

    if (query.status) {
      qb.andWhere('p.status = :status', { status: query.status });
    }

    if (query.target_type) {
      qb.andWhere('p.target_type = :targetType', {
        targetType: query.target_type,
      });
    }

    if (query.search) {
      qb.andWhere(
        '(p.transaction_id ILIKE :search OR p.payment_link_id ILIKE :search OR b.contact_name ILIKE :search OR b.phone ILIKE :search OR payAcc.username ILIKE :search OR payAcc.email ILIKE :search OR subPlan.name ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.from_date) {
      qb.andWhere('p.created_at >= :fromDate', { fromDate: new Date(query.from_date) });
    }

    if (query.to_date) {
      qb.andWhere('p.created_at <= :toDate', { toDate: new Date(query.to_date) });
    }

    qb.orderBy('p.created_at', 'DESC').skip(skip).take(limit);
    const [items, total] = await qb.getManyAndCount();

    const summaryRows = await this.paymentRepo
      .createQueryBuilder('p')
      .select('p.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('COALESCE(SUM(p.amount), 0)', 'sum_amount')
      .groupBy('p.status')
      .getRawMany<{ status: PaymentStatus; count: string; sum_amount: string }>();

    const summary = {
      total_count: 0,
      paid_count: 0,
      paid_amount: 0,
      pending_count: 0,
      pending_amount: 0,
      refunded_count: 0,
      refunded_amount: 0,
      failed_cancelled_count: 0,
    };

    for (const row of summaryRows) {
      const cnt = Number(row.count || 0);
      const amt = Number(row.sum_amount || 0);
      summary.total_count += cnt;
      if (row.status === PaymentStatus.PAID) {
        summary.paid_count += cnt;
        summary.paid_amount += amt;
      } else if (row.status === PaymentStatus.PENDING) {
        summary.pending_count += cnt;
        summary.pending_amount += amt;
      } else if (row.status === PaymentStatus.REFUNDED) {
        summary.refunded_count += cnt;
        summary.refunded_amount += amt;
      } else {
        summary.failed_cancelled_count += cnt;
      }
    }

    return {
      data: items,
      summary,
      meta: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Admin: Thông tin Merchant cổng thanh toán & đối soát dòng tiền
   */
  async getMerchantOverviewForAdmin() {
    const activeProvider = this.paymentGateway?.getActiveProviderName() || 'zalopay';
    const maskSecret = (val: string) => {
      if (!val) return '';
      if (val.length <= 8) return '••••••••';
      return `${val.slice(0, 4)}••••••••${val.slice(-4)}`;
    };

    const txSummary = await this.getAllTransactionsForAdmin({ page: 1, limit: 1 });
    const pendingRefundsCount = await this.refundRepo.count({ where: { status: RefundStatus.PENDING } });
    const processedRefundsRaw = await this.refundRepo
      .createQueryBuilder('r')
      .select('COALESCE(SUM(r.amount), 0)', 'total')
      .where('r.status = :status', { status: RefundStatus.PROCESSED })
      .getRawOne<{ total: string }>();

    const totalPaidGross = txSummary.summary.paid_amount + txSummary.summary.refunded_amount;
    const totalRefunded = Number(processedRefundsRaw?.total || txSummary.summary.refunded_amount || 0);
    const netRevenue = Math.max(0, totalPaidGross - totalRefunded);

    let merchant: Record<string, any>;
    if (activeProvider === 'sepay' && this.sePayService) {
      const cfg = this.sePayService.getConfigSummary();
      const bookingOverride = Number(
        this.configService.get<number>('sepay.bookingAmountOverride', 0),
      );
      merchant = {
        provider: `SePay VietQR (${cfg.bankCode})`,
        merchant_name: `KH BOOTH • ${cfg.accountName}`,
        app_id: `${cfg.bankCode}-${cfg.accountNumber}`,
        environment: bookingOverride > 0 ? 'LIVE_TEST_1K' : 'PRODUCTION',
        status: 'ACTIVE',
        key1_masked: `Prefix: ${cfg.orderPrefix} • Acc: ${cfg.accountNumber}`,
        key2_masked: cfg.hasWebhookApiKey ? maskSecret(cfg.webhookApiKey) : 'Chưa cấu hình API Key',
        endpoint: cfg.qrBaseUrl,
        query_endpoint: 'https://my.sepay.vn',
        refund_endpoint: 'Hoàn tiền thủ công qua ACB ONE',
        callback_url: cfg.webhookUrl,
        redirect_url: this.configService.get<string>('zalopay.redirectUrl', ''),
        bank_code: cfg.bankCode,
        account_number: cfg.accountNumber,
        account_name: cfg.accountName,
        order_prefix: cfg.orderPrefix,
        booking_amount_override: bookingOverride,
        supported_methods: [
          `VietQR ${cfg.bankCode} (Napas 24/7)`,
          'Chuyển khoản Ngân hàng 24/7',
          'Mọi App Ngân hàng VN',
        ],
      };
    } else {
      const appId = this.configService.get<number>('zalopay.appId', 553);
      const key1 = this.configService.get<string>('zalopay.key1', '');
      const key2 = this.configService.get<string>('zalopay.key2', '');
      const endpoint = this.configService.get<string>('zalopay.endpoint', '');
      const queryEndpoint = this.configService.get<string>('zalopay.queryEndpoint', '');
      const refundEndpoint = this.configService.get<string>('zalopay.refundEndpoint', '');
      const callbackUrl = this.configService.get<string>('zalopay.callbackUrl', '');
      const redirectUrl = this.configService.get<string>('zalopay.redirectUrl', '');
      const isSandbox =
        endpoint.includes('sb-openapi') || String(appId) === '553' || String(appId) === '2553';

      merchant = {
        provider: 'ZaloPay Open API v2',
        merchant_name: 'KH BOOTH Photobooth & Event',
        app_id: appId,
        environment: isSandbox ? 'SANDBOX' : 'PRODUCTION',
        status: 'ACTIVE',
        key1_masked: maskSecret(key1),
        key2_masked: maskSecret(key2),
        endpoint,
        query_endpoint: queryEndpoint,
        refund_endpoint: refundEndpoint,
        callback_url: callbackUrl,
        redirect_url: redirectUrl,
        supported_methods: ['VietQR', 'ZaloPay Wallet', 'ATM / Napas', 'Visa / Mastercard'],
      };
    }

    return {
      merchant,
      reconciliation: {
        gross_revenue: totalPaidGross,
        total_refunded: totalRefunded,
        net_revenue: netRevenue,
        paid_transactions: txSummary.summary.paid_count,
        pending_transactions: txSummary.summary.pending_count,
        pending_refund_requests: pendingRefundsCount,
        success_rate:
          txSummary.summary.total_count > 0
            ? Math.round(
                ((txSummary.summary.paid_count + txSummary.summary.refunded_count) /
                  txSummary.summary.total_count) *
                  1000,
              ) / 10
            : 0,
      },
    };
  }

  /**
   * Admin: Xem danh sách các yêu cầu hoàn tiền
   */
  async getAllRefundsForAdmin() {
    return this.refundRepo.find({
      relations: {
        booking: { account: true },
        payment: true,
        processed_by_account: true,
      },
      order: { created_at: 'DESC' },
    });
  }

  /**
   * Helper: Phát sự kiện WebSocket cập nhật khung giờ theo ngày (giờ VN UTC+7)
   */
  private toVNDateStr(d: Date): string {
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
  }

  private emitSlotsChangedForBooking(booking: Pick<Booking, 'blocked_start_at' | 'blocked_end_at'>) {
    const dates = Array.from(
      new Set([this.toVNDateStr(booking.blocked_start_at), this.toVNDateStr(booking.blocked_end_at)]),
    );
    this.eventEmitter.emit('booking.slots_changed', { dates });
  }

  private emitSlotsChangedForDateStr(dateStr: string) {
    this.eventEmitter.emit('booking.slots_changed', { dates: [dateStr] });
  }

  /**
   * Helper: Kiểm tra trùng lịch trong database
   */
  private async hasOverlappingBooking(
    blockedStart: Date,
    blockedEnd: Date,
    excludeBookingId?: string,
  ): Promise<boolean> {
    const qb = this.bookingRepo
      .createQueryBuilder('b')
      .where('b.status IN (:...activeStatuses)', {
        activeStatuses: [
          BookingStatus.PENDING_PAYMENT,
          BookingStatus.CONFIRMED,
          BookingStatus.IN_PROGRESS,
        ],
      })
      .andWhere('(b.status != :pendingStatus OR b.expires_at > :now)', {
        pendingStatus: BookingStatus.PENDING_PAYMENT,
        now: new Date(),
      })
      .andWhere('b.blocked_start_at < :newBlockedEnd AND b.blocked_end_at > :newBlockedStart', {
        newBlockedStart: blockedStart,
        newBlockedEnd: blockedEnd,
      });

    if (excludeBookingId) {
      qb.andWhere('b.id != :excludeId', { excludeId: excludeBookingId });
    }

    const count = await qb.getCount();
    return count > 0;
  }

  /**
   * Helper: Tính phí di chuyển động theo vùng cấu hình trong bảng `addon` (category = travel_fee)
   */
  private resolveTravelFee(
    config: BookingPricingConfig,
    district?: string,
    city?: string,
  ): { fee: number; zone: TravelFeeZoneConfig | null } {
    if (this.addonsService) {
      return this.addonsService.resolveTravelZone(config.travel_zones, district, city);
    }

    if (!district && !city) return { fee: 0, zone: null };
    return { fee: 0, zone: null };
  }
}
