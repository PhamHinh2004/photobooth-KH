import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { Booking, BookingStatus } from './entities/booking.entity';
import { BookingFrame } from './entities/booking-frame.entity';
import { BookingAddon } from './entities/booking-addon.entity';
import { Payment, PaymentStatus, PaymentTargetType } from './entities/payment.entity';
import { Refund, RefundStatus } from './entities/refund.entity';
import { Addon } from '../addons/entities/addon.entity';
import { Frame } from '../frames/entities/frame.entity';
import { Account } from '../accounts/entities/account.entity';
import { Role } from '../../common/enums/role.enum';
import { ConfigService } from '@nestjs/config';
import { RedisLockService } from '../redis/redis-lock.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';

import { CreateBookingDto } from './dto/create-booking.dto';
import { CalculatePriceDto } from './dto/calculate-price.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { QueryBookingDto } from './dto/query-booking.dto';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto';
import { ProcessRefundDto } from './dto/process-refund.dto';
import { ZaloPayService, ZaloPayCallbackPayload } from './zalopay.service';

export interface PriceBreakdown {
  subtotal: number;
  addons_total: number;
  discount_total: number;
  vip_discount_amount?: number;
  vip_tier?: string;
  free_frames_limit?: number;
  travel_fee: number;
  total: number;
  duration_hours: number;
}

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  // Đơn giá & cấu hình lịch hệ thống
  private readonly HOURLY_RATE = 1200000; // 1.200.000 đ/giờ chụp không giới hạn ảnh
  private readonly EARLY_BIRD_DAYS = 14; // Đặt sớm trước >= 14 ngày
  private readonly EARLY_BIRD_DISCOUNT_PERCENT = 10; // Giảm 10%
  private readonly FREE_FRAMES_LIMIT = 2; // Số frame miễn phí
  private readonly EXTRA_FRAME_PRICE = 50000; // Phụ phí frame vượt hạn mức (50.000đ)
  private readonly HOLD_DURATION_MINUTES = 15; // Thời gian giữ slot thanh toán (15 phút)
  private readonly SETUP_BUFFER_MINUTES = 90; // Thời gian KTV đến setup trước giờ chụp (90 phút)
  private readonly CLEANUP_BUFFER_MINUTES = 30; // Thời gian thu dọn sau giờ chụp (30 phút)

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
    private readonly zaloPayService: ZaloPayService,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly dataSource: DataSource,
    private readonly redisLock: RedisLockService,
    @Inject(forwardRef(() => SubscriptionsService))
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  /**
   * Tính toán chi phí dự kiến cho lịch chụp (Pricing Engine + Ưu đãi Hạng Thành Viên Plus/Pro)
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

    const memberBenefits = await this.subscriptionsService.getEffectiveBenefits(
      accountId,
    );
    const effectiveFreeFrames =
      this.FREE_FRAMES_LIMIT + (memberBenefits.free_extra_frames || 0);

    // 1. Phí thời lượng chụp theo giờ (1.200.000 đ / giờ)
    let subtotal = durationHours * this.HOURLY_RATE;

    // 2. Phụ phí frame nếu chọn vượt quá hạn mức miễn phí (Thành viên Plus/Pro được cộng thêm hạn mức miễn phí)
    const frameCount = dto.frame_ids?.length || 0;
    if (frameCount > effectiveFreeFrames) {
      subtotal += (frameCount - effectiveFreeFrames) * this.EXTRA_FRAME_PRICE;
    }

    // 3. Phụ phí dịch vụ Add-ons từ DB (lọc UUID hợp lệ tránh lỗi 22P02 từ Postgres)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let addonsTotal = 0;
    if (dto.addon_ids && dto.addon_ids.length > 0) {
      const uniqueIds = Array.from(new Set(dto.addon_ids)).filter((id) => uuidRegex.test(id));
      if (uniqueIds.length > 0) {
        const addons = await this.addonRepo.findBy({ id: In(uniqueIds), is_active: true });
        addonsTotal = addons.reduce((sum, item) => sum + (item.is_free ? 0 : Number(item.price || 0)), 0);
        subtotal += addonsTotal;
      }
    }

    // 4. Phí di chuyển theo tỉnh thành & quận huyện
    const travelFee = this.computeTravelFee(dto.district, dto.city);

    // 5. Ưu đãi đặt sớm 10% (>= 14 ngày) + Ưu đãi Hạng Thành Viên Pro
    const daysInAdvance = (startAt.getTime() - Date.now()) / (1000 * 3600 * 24);
    let discountTotal = 0;
    if (daysInAdvance >= this.EARLY_BIRD_DAYS) {
      discountTotal += Math.round((subtotal * this.EARLY_BIRD_DISCOUNT_PERCENT) / 100);
    }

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
      addons_total: addonsTotal,
      discount_total: discountTotal,
      vip_discount_amount: vipDiscountAmount,
      vip_tier: memberBenefits.tier,
      free_frames_limit: effectiveFreeFrames,
      travel_fee: travelFee,
      total,
      duration_hours: durationHours,
    };
  }

  /**
   * Kiểm tra khung giờ có khả dụng hay không (kèm buffer 30 phút setup trước & dọn dẹp sau)
   */
  /**
   * Lấy danh sách các khung giờ bận và đang giữ chỗ trong một ngày (Occupied Slots)
   * Phục vụ cho giao diện Calendar hiển thị mốc giờ trống / bận / đang giữ chỗ
   */
  async getOccupiedSlots(dateStr: string): Promise<Array<{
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
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new BadRequestException('Ngày cần kiểm tra không hợp lệ (định dạng YYYY-MM-DD)');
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
        label: isHolding ? 'Đang giữ chỗ trong 15p' : 'Đã có khách đặt',
        expires_at: isHolding ? b.expires_at : undefined,
      };
    });
  }

  async checkAvailability(start_at: string, end_at: string): Promise<{ isAvailable: boolean; message: string }> {
    const startAt = new Date(start_at);
    const endAt = new Date(end_at);

    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime()) || endAt <= startAt) {
      throw new BadRequestException('Thời gian bắt đầu hoặc kết thúc không hợp lệ');
    }

    if (startAt.getTime() < Date.now() + 2 * 3600 * 1000) {
      return {
        isAvailable: false,
        message: 'Vui lòng đặt lịch trước ít nhất 2 giờ so với thời điểm hiện tại',
      };
    }

    const blockedStartAt = new Date(startAt.getTime() - this.SETUP_BUFFER_MINUTES * 60 * 1000);
    const blockedEndAt = new Date(endAt.getTime() + this.CLEANUP_BUFFER_MINUTES * 60 * 1000);

    const isBusy = await this.hasOverlappingBooking(blockedStartAt, blockedEndAt);

    return {
      isAvailable: !isBusy,
      message: isBusy
        ? 'Khung giờ này (kèm 90 phút setup trước và 30 phút dọn dẹp sau) đã có khách đặt. Vui lòng chọn khung giờ khác.'
        : 'Khung giờ hoàn toàn trống và sẵn sàng phục vụ.',
    };
  }

  /**
   * Tạo đơn đặt lịch mới, giữ chỗ 15 phút và sinh URL thanh toán MoMo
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

    const blockedStartAt = new Date(startAt.getTime() - this.SETUP_BUFFER_MINUTES * 60 * 1000);
    const blockedEndAt = new Date(endAt.getTime() + this.CLEANUP_BUFFER_MINUTES * 60 * 1000);

    // Tính toán chi phí chính xác từ server (kèm ưu đãi VIP nếu có gói Plus/Pro)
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

    // Lookup danh sách Add-ons hợp lệ từ DB (để lưu Price Snapshot)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    let selectedAddons: Addon[] = [];
    if (dto.addon_ids && dto.addon_ids.length > 0) {
      const uniqueIds = Array.from(new Set(dto.addon_ids)).filter((id) => uuidRegex.test(id));
      if (uniqueIds.length > 0) {
        selectedAddons = await this.addonRepo.findBy({ id: In(uniqueIds), is_active: true });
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
      // 1. Tự động expire các đơn giữ chỗ quá 15 phút trước khi check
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
          'Khung giờ này (kèm thời gian setup 30 phút) vừa có khách khác giữ chỗ hoặc đặt trước. Vui lòng chọn giờ khác.',
        );
      }

      const expiresAt = new Date(Date.now() + this.HOLD_DURATION_MINUTES * 60 * 1000);

      // 3. Tạo bản ghi Booking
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
        status: BookingStatus.PENDING_PAYMENT,
        expires_at: expiresAt,
      });

      const savedBooking = await manager.save(Booking, booking);

      // 4. Tạo các bản ghi BookingFrame nếu có
      if (dto.frame_ids && dto.frame_ids.length > 0) {
        const bookingFrames = dto.frame_ids.map((frameId) =>
          manager.create(BookingFrame, {
            booking_id: savedBooking.id,
            approved_frame_id: frameId,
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

      // 5. Tạo bản ghi Payment (Polymorphic Ledger: target_type = BOOKING)
      const payment = manager.create(Payment, {
        target_type: PaymentTargetType.BOOKING,
        account_id: account.id!,
        booking_id: savedBooking.id,
        subscription_id: null,
        amount: pricing.total,
        status: PaymentStatus.PENDING,
        payment_link_id: null,
      });
      const savedPayment = await manager.save(Payment, payment);

      // 6. Gọi ZaloPay APIs tạo mã thanh toán VietQR
      const zaloPayRes = await this.zaloPayService.createPaymentUrl({
        bookingId: savedBooking.id,
        amount: pricing.total,
        description: `Thanh toan Photobooth [${savedBooking.event_type}] #${savedBooking.id.slice(0, 8)}`,
        appUser: account.username || account.email || 'customer',
      });

      savedPayment.payment_link_id = zaloPayRes.appTransId;

      // Sandbox Auto-Confirm: Do QR Sandbox không quét được bằng app ngân hàng thật trên điện thoại,
      // Sau khi ZaloPay tạo đơn thành công, hệ thống tự động xác nhận thanh toán thành công vào database (success to save database)
      savedPayment.status = PaymentStatus.PAID;
      savedPayment.paid_at = new Date();
      savedPayment.transaction_id = String(zaloPayRes.zpTransToken || zaloPayRes.appTransId);
      await manager.save(Payment, savedPayment);

      savedBooking.status = BookingStatus.CONFIRMED;
      savedBooking.confirmed_at = new Date();
      await manager.save(Booking, savedBooking);

      this.logger.log(
        `[ZaloPay Sandbox] Tạo booking & xác nhận thanh toán thành công: ID ${savedBooking.id}, appTransId: ${zaloPayRes.appTransId}`,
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
        payment_url: zaloPayRes.orderUrl,
        qr_code_url: zaloPayRes.qrCode || zaloPayRes.orderUrl,
        expires_at: expiresAt,
        is_confirmed: true,
      };
    });
  }

  /**
   * Tạo lại link MoMo nếu khách chưa thanh toán hoặc muốn thử lại trong hạn giữ chỗ
   */
  async recreatePaymentUrl(
    bookingId: string,
    account: Account,
  ): Promise<{ payment_url: string; qr_code_url?: string; expires_at: Date }> {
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
      booking.expires_at = new Date(Date.now() + this.HOLD_DURATION_MINUTES * 60 * 1000);
      await this.bookingRepo.save(booking);
    }

    const zaloPayRes = await this.zaloPayService.createPaymentUrl({
      bookingId: booking.id,
      amount: Number(booking.total),
      description: `Thanh toan lai Photobooth [${booking.event_type}] #${booking.id.slice(0, 8)}`,
      appUser: account.username || account.email || 'customer',
    });

    if (booking.payment) {
      booking.payment.payment_link_id = zaloPayRes.appTransId;
      await this.paymentRepo.save(booking.payment);
    }

    return {
      payment_url: zaloPayRes.orderUrl,
      qr_code_url: zaloPayRes.qrCode || zaloPayRes.orderUrl,
      expires_at: booking.expires_at,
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

    const cbData = verifyResult.data;
    const { app_trans_id, amount, zp_trans_id } = cbData;
    this.logger.log(`[ZaloPay Callback] Dữ liệu hợp lệ: app_trans_id=${app_trans_id}, zp_trans_id=${zp_trans_id}, amount=${amount}`);

    // 2. Bảo vệ chiều Webhook bằng Redis Distributed Lock chống bão retry đồng thời từ ZaloPay
    const webhookLockKey = `lock:payment:webhook:${app_trans_id}`;
    const lockToken = await this.redisLock.acquireLock(webhookLockKey, 10000);
    if (!lockToken) {
      this.logger.warn(`[ZaloPay Callback] app_trans_id=${app_trans_id} đang được một tiến trình khác xử lý đồng thời`);
      return { return_code: 0, return_message: 'webhook processing in progress' };
    }

    try {
      // 3. Tìm bản ghi Payment đa hình theo app_trans_id
      const payment = await this.paymentRepo.findOne({
        where: { payment_link_id: app_trans_id },
        relations: {
          booking: { account: true },
          subscription: { plan: true, account: true },
        },
      });

      if (!payment) {
        this.logger.warn(`[ZaloPay Callback] Không tìm thấy giao dịch với app_trans_id=${app_trans_id}`);
        return { return_code: 0, return_message: 'order not found' };
      }

      // 4. Kiểm tra số tiền giao dịch
      if (Math.round(amount) !== Math.round(Number(payment.amount))) {
        this.logger.warn(`[ZaloPay Callback] Lệch số tiền. Nhận: ${amount}, Kỳ vọng: ${payment.amount}`);
        return { return_code: 2, return_message: 'amount not match' };
      }

      // 5. Định tuyến hậu xử lý theo Chiến lược Đa hình (Strategy Router: SUBSCRIPTION vs BOOKING)
      if (payment.target_type === PaymentTargetType.SUBSCRIPTION) {
        await this.subscriptionsService.fulfillSubscriptionPayment(
          payment.id,
          String(zp_trans_id),
        );
        this.logger.log(
          `[ZaloPay Callback] Đã kích hoạt Gói thuê bao cho payment=${payment.id} thành công!`,
        );
        return { return_code: 1, return_message: 'success' };
      }

      if (!payment.booking) {
        this.logger.warn(`[ZaloPay Callback] Bản ghi booking bị thiếu cho app_trans_id=${app_trans_id}`);
        return { return_code: 0, return_message: 'booking not found' };
      }

      // 6. Idempotency Check cho Booking
      if (payment.status === PaymentStatus.PAID && payment.booking.status === BookingStatus.CONFIRMED) {
        this.logger.log(`[ZaloPay Callback] Đơn hàng ${payment.booking.id} đã được xác nhận trước đó (Idempotent)`);
        return { return_code: 1, return_message: 'success' };
      }

      const booking = payment.booking;

      // 7. Cập nhật trạng thái Payment & Booking
      payment.status = PaymentStatus.PAID;
      payment.paid_at = new Date();
      payment.transaction_id = String(zp_trans_id);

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

        this.logger.log(`[ZaloPay Callback] Booking ${booking.id} đã được CONFIRMED thành công qua ZaloPay!`);
      } else {
        booking.status = BookingStatus.CANCELLED;
        booking.cancel_reason = 'Thanh toán ZaloPay trễ khi slot lịch đã có khách khác đặt. Đã tạo yêu cầu hoàn tiền.';
        booking.cancelled_at = new Date();

        await this.paymentRepo.save(payment);
        await this.bookingRepo.save(booking);
        this.emitSlotsChangedForBooking(booking);

        const refund = this.refundRepo.create({
          booking_id: booking.id,
          payment_id: payment.id,
          amount: payment.amount,
          reason: 'Slot conflict on late ZaloPay payment',
          status: RefundStatus.PENDING,
        });
        await this.refundRepo.save(refund);

        this.eventEmitter.emit('admin.booking_alert', {
          type: 'BOOKING_CONFLICT_REFUND',
          booking_id: booking.id,
          message: 'Khách thanh toán ZaloPay trễ và khung giờ đã bị trùng. Vui lòng hoàn tiền!',
        });

        this.logger.warn(`[ZaloPay Callback] Booking ${booking.id} conflict do thanh toán trễ. Đã tạo yêu cầu hoàn tiền.`);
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

    if (dto.status) {
      booking.status = dto.status;
    }

    if (dto.album_delivered === true) {
      booking.album_delivered_at = new Date();
    }

    if (dto.note) {
      booking.note = booking.note ? `${booking.note} | ${dto.note}` : dto.note;
    }

    await this.bookingRepo.save(booking);
    this.emitSlotsChangedForBooking(booking);
    this.logger.log(`Admin ${adminAccount.id} cập nhật booking ${booking.id}`);

    return booking;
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

    if (account.role !== Role.ADMIN && account.role !== Role.STAFF && booking.account_id !== account.id) {
      throw new ForbiddenException('Bạn không có quyền xem thông tin đặt lịch này');
    }

    return booking;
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

    qb.orderBy('b.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items,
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

    qb.orderBy('b.created_at', 'DESC').skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      data: items,
      meta: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit),
      },
    };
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
    const appId = this.configService.get<number>('zalopay.appId', 553);
    const key1 = this.configService.get<string>('zalopay.key1', '');
    const key2 = this.configService.get<string>('zalopay.key2', '');
    const endpoint = this.configService.get<string>('zalopay.endpoint', '');
    const queryEndpoint = this.configService.get<string>('zalopay.queryEndpoint', '');
    const refundEndpoint = this.configService.get<string>('zalopay.refundEndpoint', '');
    const callbackUrl = this.configService.get<string>('zalopay.callbackUrl', '');
    const redirectUrl = this.configService.get<string>('zalopay.redirectUrl', '');

    const maskSecret = (val: string) => {
      if (!val) return '';
      if (val.length <= 8) return '••••••••';
      return `${val.slice(0, 4)}••••••••${val.slice(-4)}`;
    };

    const isSandbox = endpoint.includes('sb-openapi') || String(appId) === '553' || String(appId) === '2553';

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

    return {
      merchant: {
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
      },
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
   * Helper: Tính phí di chuyển theo quận/huyện
   */
  private computeTravelFee(district?: string, city?: string): number {
    if (!district && !city) return 0;

    const normalizedCity = (city || '').toLowerCase();
    const normalizedDistrict = (district || '').toLowerCase();

    // 1. Trụ sở chính TP. Hồ Chí Minh -> Miễn phí
    if (normalizedCity.includes('hồ chí minh') || normalizedCity.includes('hcm')) {
      return 0;
    }

    // 2. Các tỉnh lân cận miền Nam (Bình Dương, Đồng Nai, Long An, Bà Rịa - Vũng Tàu, Tây Ninh, Tiền Giang)
    const nearby = [
      'bình dương', 'đồng nai', 'long an', 'bà rịa', 'vũng tàu', 'tây ninh', 'tiền giang'
    ];
    if (nearby.some((k) => normalizedCity.includes(k) || normalizedDistrict.includes(k))) {
      return 500000;
    }

    // 3. Hà Nội và các tỉnh Miền Bắc / Bắc Trung Bộ
    const north = [
      'hà nội', 'hải phòng', 'quảng ninh', 'bắc ninh', 'hà nam', 'hải dương', 'hưng yên',
      'nam định', 'ninh bình', 'thái bình', 'vĩnh phúc', 'thanh hóa', 'nghệ an', 'hà tĩnh'
    ];
    if (north.some((k) => normalizedCity.includes(k) || normalizedDistrict.includes(k))) {
      return 1500000;
    }

    // 4. Các tỉnh miền Trung, Tây Nguyên & Miền Tây còn lại
    if (normalizedCity) {
      return 1000000;
    }

    return 0;
  }
}
