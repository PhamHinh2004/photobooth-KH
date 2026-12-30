import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';
import { RequestLang } from '../../../core/utils/request-lang.util';

import { SubscriptionPlan } from './entities/subscription-plan.entity';
import {
  SubscriptionStatus,
  UserSubscription,
} from './entities/user-subscription.entity';
import {
  Payment,
  PaymentStatus,
  PaymentTargetType,
} from '../../payments/entities/payment.entity';
import { Frame } from '../../photobooth/frames/entities/frame.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Role } from '../../../core/enums/role.enum';
import {
  canAccessTier,
  SubscriptionTier,
  TIER_RANK,
} from '../../../core/enums/subscription-tier.enum';
import { RedisLockService } from '../../../infrastructure/redis/redis-lock.service';
import { ZaloPayService } from '../../payments/providers/zalopay.service';
import { PaymentGatewayService } from '../../payments/payment-gateway.service';
import {
  BankTransferInfo,
  PaymentProviderName,
} from '../../payments/providers/payment-provider.interface';
import {
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
} from './dto/upsert-plan.dto';

export type CheckoutMode = 'NEW' | 'EXTEND' | 'UPGRADE';

export interface SubscriptionQuote {
  mode: CheckoutMode;
  plan: SubscriptionPlan;
  base_price: number;
  prorated_credit: number;
  unused_days: number;
  payable_amount: number;
  estimated_period_start: Date;
  estimated_period_end: Date;
  current_subscription_id: string | null;
  current_tier: SubscriptionTier;
}

export interface CheckoutSubscriptionResult {
  subscription: UserSubscription;
  payment_id: string;
  payment_url: string;
  qr_code_url: string;
  qr_type?: 'image_url' | 'raw_text';
  payment_provider?: PaymentProviderName;
  order_code?: string;
  bank_info?: BankTransferInfo;
  app_trans_id: string;
  expires_at: Date;
  pricing: {
    mode: CheckoutMode;
    base_price: number;
    prorated_credit: number;
    unused_days: number;
    payable_amount: number;
    estimated_period_end: Date;
  };
  idempotent_replayed?: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const HOLD_MINUTES = 15;
const MIN_PAYMENT_AMOUNT = 1000;

@Injectable()
export class SubscriptionsService implements OnModuleInit {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(UserSubscription)
    private readonly userSubRepo: Repository<UserSubscription>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    @InjectRepository(Frame)
    private readonly frameRepo: Repository<Frame>,
    private readonly redisLock: RedisLockService,
    private readonly zaloPayService: ZaloPayService,
    private readonly eventEmitter: EventEmitter2,
    private readonly dataSource: DataSource,
    @Optional()
    private readonly paymentGateway?: PaymentGatewayService,
  ) {}

  async onModuleInit() {
    try {
      await this.seedDefaultPlansIfEmpty();
    } catch (err: any) {
      this.logger.warn(
        `[Subscriptions] Bỏ qua seed mặc định lúc khởi động: ${err?.message}`,
      );
    }
  }

  /**
   * Tự động khởi tạo 4 gói chuẩn (Plus Tuần, Plus Tháng, Pro Tháng, Pro Năm) nếu bảng trống
   */
  async seedDefaultPlansIfEmpty(): Promise<void> {
    const count = await this.planRepo.count();
    if (count > 0) return;

    const defaults: Partial<SubscriptionPlan>[] = [
      {
        code: 'PLUS_7D',
        name: 'KH Plus • Pass Tuần (7 Ngày)',
        description:
          'Mở khóa toàn bộ kho Frame Plus độc quyền cho các dịp đi chơi, kỷ niệm, lễ tốt nghiệp trong 7 ngày.',
        tier: SubscriptionTier.PLUS,
        duration_days: 7,
        price: 19000,
        booking_discount_pct: 0,
        free_extra_frames: 0,
        features: [
          'Mở khóa toàn bộ kho Frame hạng Plus',
          'Chủ phòng mở khóa Frame Plus cho cả phòng chụp nhóm LiveKit',
          'Tải ảnh gốc chất lượng cao & chia sẻ QR tức thì',
        ],
        sort_order: 1,
        is_active: true,
      },
      {
        code: 'PLUS_30D',
        name: 'KH Plus • Gói Tháng',
        description:
          'Trải nghiệm trọn vẹn kho Frame Plus cập nhật mới hàng tuần suốt 30 ngày.',
        tier: SubscriptionTier.PLUS,
        duration_days: 30,
        price: 49000,
        booking_discount_pct: 0,
        free_extra_frames: 1,
        features: [
          'Mở khóa toàn bộ kho Frame hạng Plus trong 30 ngày',
          'Chủ phòng mở khóa Frame Plus cho cả nhóm chụp LiveKit',
          'Tặng thêm +1 mẫu Frame miễn phí khi đặt lịch sự kiện',
        ],
        sort_order: 2,
        is_active: true,
      },
      {
        code: 'PRO_30D',
        name: 'KH Pro • Gói Tháng VIP',
        description:
          'Đặc quyền cao nhất: Mở khóa 100% kho Frame Pro & Plus kèm ưu đãi VIP khi thuê Photobooth sự kiện.',
        tier: SubscriptionTier.PRO,
        duration_days: 30,
        price: 99000,
        booking_discount_pct: 5,
        free_extra_frames: 2,
        features: [
          'Mở khóa 100% kho Frame Pro & Plus giới hạn',
          'Chủ phòng mở khóa toàn bộ Frame VIP cho phòng LiveKit',
          'Giảm ngay 5% VIP + Tặng thêm 2 Frame khi đặt lịch Photobooth sự kiện',
          'Hỗ trợ khấu trừ tự động (Proration) khi nâng cấp từ Plus',
        ],
        sort_order: 3,
        is_active: true,
      },
      {
        code: 'PRO_365D',
        name: 'KH Pro • Gói Năm (Tiết kiệm 33%)',
        description:
          'Trọn năm sáng tạo không giới hạn với toàn bộ kho Frame VIP và đặc quyền sự kiện cao nhất.',
        tier: SubscriptionTier.PRO,
        duration_days: 365,
        price: 799000,
        booking_discount_pct: 10,
        free_extra_frames: 3,
        features: [
          'Mở khóa 100% kho Frame Pro & Plus suốt 365 ngày',
          'Tiết kiệm 33% so với thanh toán từng tháng',
          'Giảm ngay 10% VIP + Tặng thêm 3 Frame khi đặt lịch Photobooth sự kiện',
          'Huy hiệu VIP Pro nổi bật trên hồ sơ',
        ],
        sort_order: 4,
        is_active: true,
      },
    ];

    await this.planRepo.save(this.planRepo.create(defaults));
    this.logger.log('[Subscriptions] Đã seed 4 gói thuê bao mặc định (Plus/Pro)');
  }

  private localizePlan(plan: SubscriptionPlan, lang: RequestLang): SubscriptionPlan {
    if (lang !== 'en' || !plan) return plan;

    const PLAN_EN_BY_CODE: Record<
      string,
      { name: string; description: string; features: string[] }
    > = {
      PLUS_7D: {
        name: 'KH Plus • 7-Day Pass',
        description:
          'Unlock the entire exclusive Plus frame collection for hangouts, anniversaries, and graduations over 7 days.',
        features: [
          'Unlock all Plus-tier frame templates',
          'Room host unlocks Plus frames for the entire LiveKit group booth',
          'Download full-HD original photos & instant QR sharing',
        ],
      },
      PLUS_30D: {
        name: 'KH Plus • Monthly Plan',
        description:
          'Enjoy the full Plus frame library updated weekly with fresh designs for 30 days.',
        features: [
          'Unlock all Plus-tier frame templates for 30 days',
          'Room host unlocks Plus frames for the entire LiveKit group booth',
          'Get +1 bonus custom frame free when booking an event booth',
        ],
      },
      PRO_30D: {
        name: 'KH Pro • VIP Monthly Plan',
        description:
          'Ultimate privileges: unlock 100% of Pro & Plus frames plus exclusive VIP perks for event photobooth bookings.',
        features: [
          'Unlock 100% of limited-edition Pro & Plus frame collections',
          'Room host unlocks all VIP frames for LiveKit group rooms',
          'Instant 5% VIP discount + 2 extra frames for event photobooth bookings',
          'Automatic prorated credit when upgrading from Plus',
        ],
      },
      PRO_365D: {
        name: 'KH Pro • Annual Plan (Save 33%)',
        description:
          'A full year of unlimited creativity with the entire VIP frame catalog and highest event privileges.',
        features: [
          'Unlock 100% of Pro & Plus frame collections for 365 days',
          'Save 33% compared to paying monthly',
          'Instant 10% VIP discount + 3 extra frames for event photobooth bookings',
          'Highlighted VIP Pro badge on your profile',
        ],
      },
    };

    const code = (plan.code || '').toUpperCase();
    const tr = PLAN_EN_BY_CODE[code];
    if (!tr) return plan;

    return {
      ...plan,
      name: tr.name,
      description: plan.description ? tr.description : plan.description,
      features:
        Array.isArray(plan.features) && plan.features.length > 0
          ? tr.features
          : plan.features,
    };
  }

  async getPublicPlans(lang: RequestLang = 'vi'): Promise<SubscriptionPlan[]> {
    const plans = await this.planRepo.find({
      where: { is_active: true },
      order: { sort_order: 'ASC', price: 'ASC' },
    });
    return plans.map((plan) => this.localizePlan(plan, lang));
  }

  /**
   * Thuật toán tính toán báo giá thuần (Pure Deterministic Math):
   * - NEW: Mua mới khi chưa có gói active
   * - EXTEND (Time-Stacking): Mua cùng bậc hạng -> nối tiếp ngày hết hạn
   * - UPGRADE (Proration): Nâng cấp lên hạng cao hơn -> khấu trừ giá trị chưa sử dụng của gói cũ
   * - DOWNGRADE: Chặn hạ cấp trả phí ngay giữa kỳ để bảo vệ quyền lợi cao hơn đang còn hạn
   */
  computeSubscriptionQuote(
    targetPlan: SubscriptionPlan,
    activeSub: (UserSubscription & { plan?: SubscriptionPlan }) | null,
    now: Date = new Date(),
    lang: RequestLang = 'vi',
  ): SubscriptionQuote {
    const localizedPlan = this.localizePlan(targetPlan, lang);
    const basePrice = Math.round(Number(targetPlan.price));
    const durationMs = targetPlan.duration_days * MS_PER_DAY;

    const isStillValid =
      activeSub &&
      activeSub.status === SubscriptionStatus.ACTIVE &&
      activeSub.current_period_end &&
      new Date(activeSub.current_period_end).getTime() > now.getTime();

    if (!isStillValid || !activeSub) {
      return {
        mode: 'NEW',
        plan: localizedPlan,
        base_price: basePrice,
        prorated_credit: 0,
        unused_days: 0,
        payable_amount: basePrice,
        estimated_period_start: now,
        estimated_period_end: new Date(now.getTime() + durationMs),
        current_subscription_id: null,
        current_tier: SubscriptionTier.FREE,
      };
    }

    const currentRank = TIER_RANK[activeSub.tier] ?? 0;
    const targetRank = TIER_RANK[targetPlan.tier] ?? 0;

    if (targetRank < currentRank) {
      const endDateStr = new Date(activeSub.current_period_end!).toLocaleDateString(
        lang === 'en' ? 'en-US' : 'vi-VN',
      );
      throw new BadRequestException(
        lang === 'en'
          ? `You currently have an active "${activeSub.tier.toUpperCase()}" tier valid until ${endDateStr}. Please finish your current billing cycle or cancel auto-renewal before switching to a lower tier.`
          : `Bạn đang sử dụng gói hạng "${activeSub.tier.toUpperCase()}" cao hơn và còn hạn đến ${endDateStr}. Vui lòng sử dụng hết kỳ hạn hiện tại hoặc hủy gia hạn cuối kỳ trước khi chuyển xuống gói thấp hơn.`,
      );
    }

    const currentEnd = new Date(activeSub.current_period_end!);

    // Cùng hạng (VD: Plus -> Plus hoặc Pro -> Pro): Cộng dồn thời gian (Time-Stacking)
    if (targetRank === currentRank) {
      const stackedEnd = new Date(
        Math.max(now.getTime(), currentEnd.getTime()) + durationMs,
      );
      return {
        mode: 'EXTEND',
        plan: localizedPlan,
        base_price: basePrice,
        prorated_credit: 0,
        unused_days: Number(
          ((currentEnd.getTime() - now.getTime()) / MS_PER_DAY).toFixed(2),
        ),
        payable_amount: basePrice,
        estimated_period_start: activeSub.current_period_start || now,
        estimated_period_end: stackedEnd,
        current_subscription_id: activeSub.id,
        current_tier: activeSub.tier,
      };
    }

    // Nâng cấp giữa kỳ (VD: Plus -> Pro): Tính khấu hao Proration theo tỷ lệ thời gian còn lại
    const remainingMs = Math.max(0, currentEnd.getTime() - now.getTime());
    const oldPlanDays = activeSub.plan?.duration_days || 30;
    const oldPlanPrice = Number(activeSub.plan?.price || 0);
    const totalOldCycleMs = Math.max(MS_PER_DAY, oldPlanDays * MS_PER_DAY);

    const unusedRatio = Math.min(1, remainingMs / totalOldCycleMs);
    const rawCredit = Math.floor(oldPlanPrice * unusedRatio);
    const maxAllowedCredit = Math.max(0, basePrice - MIN_PAYMENT_AMOUNT);
    const proratedCredit = Math.min(rawCredit, maxAllowedCredit);
    const payableAmount = Math.max(MIN_PAYMENT_AMOUNT, basePrice - proratedCredit);

    return {
      mode: 'UPGRADE',
      plan: localizedPlan,
      base_price: basePrice,
      prorated_credit: proratedCredit,
      unused_days: Number((remainingMs / MS_PER_DAY).toFixed(2)),
      payable_amount: payableAmount,
      estimated_period_start: now,
      estimated_period_end: new Date(now.getTime() + durationMs),
      current_subscription_id: activeSub.id,
      current_tier: activeSub.tier,
    };
  }

  /**
   * Đọc hạng thành viên hiện tại theo Cache-Aside trên Redis (< 1ms)
   */
  async getEffectiveBenefits(accountId?: string | null): Promise<{
    tier: SubscriptionTier;
    current_period_end: string | null;
    booking_discount_pct: number;
    free_extra_frames: number;
  }> {
    if (!accountId) {
      return {
        tier: SubscriptionTier.FREE,
        current_period_end: null,
        booking_discount_pct: 0,
        free_extra_frames: 0,
      };
    }

    const cached = await this.redisLock.getCachedTier(accountId);
    if (cached) {
      return {
        tier: cached.tier as SubscriptionTier,
        current_period_end: cached.current_period_end,
        booking_discount_pct: cached.booking_discount_pct,
        free_extra_frames: cached.free_extra_frames,
      };
    }

    const active = await this.findActiveSubscription(accountId);
    if (!active) {
      const freePayload = {
        tier: SubscriptionTier.FREE,
        current_period_end: null,
        booking_discount_pct: 0,
        free_extra_frames: 0,
      };
      await this.redisLock.setCachedTier(accountId, freePayload, 180);
      return freePayload;
    }

    const payload = {
      tier: active.tier,
      current_period_end: active.current_period_end
        ? new Date(active.current_period_end).toISOString()
        : null,
      booking_discount_pct: Number(active.plan?.booking_discount_pct || 0),
      free_extra_frames: Number(active.plan?.free_extra_frames || 0),
    };
    await this.redisLock.setCachedTier(accountId, payload, 300);
    return payload;
  }

  async getEffectiveTier(accountId?: string | null): Promise<SubscriptionTier> {
    const benefits = await this.getEffectiveBenefits(accountId);
    return benefits.tier;
  }

  /**
   * Chốt chặn quyền sử dụng Frame ở tầng Backend (dùng cho cả Chụp đơn & Phòng LiveKit)
   */
  async assertCanUseFrame(
    accountId: string | null | undefined,
    frameId: string,
    contextLabel = 'chụp ảnh',
  ): Promise<Frame> {
    const frame = await this.frameRepo.findOne({ where: { id: frameId } });
    if (!frame) {
      throw new NotFoundException('Không tìm thấy mẫu frame yêu cầu');
    }

    const requiredTier = frame.required_tier || SubscriptionTier.FREE;
    if (requiredTier === SubscriptionTier.FREE) {
      return frame;
    }

    const userTier = await this.getEffectiveTier(accountId);
    if (!canAccessTier(userTier, requiredTier)) {
      throw new ForbiddenException(
        `Mẫu frame "${frame.name}" thuộc kho độc quyền hạng ${requiredTier.toUpperCase()}. Vui lòng nâng cấp gói ${requiredTier.toUpperCase()} trở lên để ${contextLabel}.`,
      );
    }

    return frame;
  }

  async findActiveSubscription(accountId: string): Promise<UserSubscription | null> {
    const now = new Date();
    const active = await this.userSubRepo.findOne({
      where: {
        account_id: accountId,
        status: SubscriptionStatus.ACTIVE,
      },
      relations: { plan: true },
    });

    if (!active) return null;

    // Lazy expiration check nếu Cron chưa kịp quét
    if (
      active.current_period_end &&
      new Date(active.current_period_end).getTime() <= now.getTime()
    ) {
      active.status = SubscriptionStatus.EXPIRED;
      await this.userSubRepo.save(active);
      await this.redisLock.invalidateTierCache(accountId);
      return null;
    }

    return active;
  }

  async getMySubscriptionOverview(accountId: string, lang: RequestLang = 'vi') {
    const [active, history] = await Promise.all([
      this.findActiveSubscription(accountId),
      this.userSubRepo.find({
        where: { account_id: accountId },
        relations: { plan: true },
        order: { created_at: 'DESC' },
        take: 15,
      }),
    ]);

    const now = Date.now();
    const remainingDays =
      active && active.current_period_end
        ? Math.max(
            0,
            Number(
              (
                (new Date(active.current_period_end).getTime() - now) /
                MS_PER_DAY
              ).toFixed(1),
            ),
          )
        : 0;

    const localizedActive =
      active && active.plan
        ? { ...active, plan: this.localizePlan(active.plan, lang) }
        : active;

    const localizedHistory = history.map((item) =>
      item.plan ? { ...item, plan: this.localizePlan(item.plan, lang) } : item,
    );

    return {
      current_tier: active ? active.tier : SubscriptionTier.FREE,
      active_subscription: localizedActive,
      remaining_days: remainingDays,
      benefits: active
        ? {
            booking_discount_pct: active.plan?.booking_discount_pct || 0,
            free_extra_frames: active.plan?.free_extra_frames || 0,
          }
        : {
            booking_discount_pct: 0,
            free_extra_frames: 0,
          },
      history: localizedHistory,
    };
  }

  async previewCheckout(
    accountId: string,
    planId: string,
    lang: RequestLang = 'vi',
  ) {
    const plan = await this.planRepo.findOne({
      where: { id: planId, is_active: true },
    });
    if (!plan) {
      throw new NotFoundException(
        lang === 'en'
          ? 'Subscription plan does not exist or is no longer available'
          : 'Gói thuê bao không tồn tại hoặc đã ngừng kinh doanh',
      );
    }

    const activeSub = await this.findActiveSubscription(accountId);
    const quote = this.computeSubscriptionQuote(plan, activeSub, new Date(), lang);

    return {
      mode: quote.mode,
      plan: quote.plan,
      current_tier: quote.current_tier,
      payment_provider: this.paymentGateway?.getActiveProviderName() || 'zalopay',
      base_price: quote.base_price,
      prorated_credit: quote.prorated_credit,
      unused_days: quote.unused_days,
      payable_amount: quote.payable_amount,
      estimated_period_start: quote.estimated_period_start,
      estimated_period_end: quote.estimated_period_end,
    };
  }

  private async resolveValidCachedCheckout(
    accountId: string,
    idempotencyKey: string | undefined,
    planId: string,
  ): Promise<CheckoutSubscriptionResult | null> {
    const cachedResult = await this.redisLock.checkIdempotency<CheckoutSubscriptionResult>(
      'sub_checkout',
      accountId,
      idempotencyKey,
      { planId },
    );
    if (!cachedResult) {
      return null;
    }

    const subId = cachedResult.subscription?.id;
    if (!subId) {
      return { ...cachedResult, idempotent_replayed: true };
    }

    const dbSub = await this.userSubRepo.findOne({ where: { id: subId } });
    const isExpiredPending =
      dbSub?.status === SubscriptionStatus.PENDING_PAYMENT &&
      dbSub.expires_hold_at &&
      new Date(dbSub.expires_hold_at).getTime() <= Date.now();

    if (
      !dbSub ||
      dbSub.status === SubscriptionStatus.CANCELLED ||
      dbSub.status === SubscriptionStatus.EXPIRED ||
      isExpiredPending
    ) {
      await this.redisLock.invalidateIdempotency(
        'sub_checkout',
        accountId,
        idempotencyKey,
      );
      return null;
    }

    return {
      ...cachedResult,
      subscription: {
        ...cachedResult.subscription,
        status: dbSub.status,
      },
      idempotent_replayed: true,
    };
  }

  /**
   * Khởi tạo giao dịch thanh toán Gói thuê bao qua Payment Gateway đang kích hoạt (SePay VietQR / ZaloPay):
   * - Lớp 1: Redis Idempotency-Key (chặn click lặp tuần tự trong 15 phút, tự bỏ qua cache đã bị hủy/hết hạn)
   * - Lớp 2: Redis Distributed Mutex Lock với Atomic Lua Script (chặn Double-Click cùng mili-giây)
   * - Lớp 3: PostgreSQL Transaction + Advisory Lock fallback
   */
  async checkoutSubscription(
    account: Account,
    planId: string,
    idempotencyKey?: string,
    lang: RequestLang = 'vi',
  ): Promise<CheckoutSubscriptionResult> {
    const accountId = account.id!;

    // 1. Kiểm tra Idempotency Cache trước khi chiếm lock
    const cachedResult = await this.resolveValidCachedCheckout(
      accountId,
      idempotencyKey,
      planId,
    );
    if (cachedResult) {
      return cachedResult;
    }

    const lockKey = `lock:sub:checkout:${accountId}`;
    return this.redisLock.withLock(
      lockKey,
      12000,
      lang === 'en'
        ? 'Generating a payment code for your account. Please do not click repeatedly.'
        : 'Hệ thống đang khởi tạo mã thanh toán cho tài khoản của bạn. Vui lòng không bấm lặp nhiều lần.',
      async ({ isFallback }) => {
        // Kiểm tra lại Idempotency sau khi vào vùng khóa (Double-Checked Locking)
        const doubleCheck = await this.resolveValidCachedCheckout(
          accountId,
          idempotencyKey,
          planId,
        );
        if (doubleCheck) {
          return doubleCheck;
        }

        const plan = await this.planRepo.findOne({
          where: { id: planId, is_active: true },
        });
        if (!plan) {
          throw new NotFoundException(
            lang === 'en'
              ? 'Subscription plan does not exist or is temporarily unavailable'
              : 'Gói thuê bao không tồn tại hoặc đã tạm ngừng mở bán',
          );
        }

        const activeSub = await this.findActiveSubscription(accountId);
        const quote = this.computeSubscriptionQuote(plan, activeSub, new Date(), lang);
        const orderRefId = randomUUID();
        const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);

        const modeLabel =
          quote.mode === 'UPGRADE'
            ? 'Nang cap'
            : quote.mode === 'EXTEND'
              ? 'Gia han'
              : 'Dang ky';

        // Gọi cổng thanh toán đang hoạt động (SePay / ZaloPay) BÊN NGOÀI DB Transaction để không giữ kết nối Neon PostgreSQL
        const paymentOrder = this.paymentGateway
          ? await this.paymentGateway.createOrder({
              orderId: orderRefId,
              targetType: 'subscription',
              amount: quote.payable_amount,
              description: `${modeLabel} ${plan.name} #${orderRefId.slice(0, 8)}`,
              appUser: account.username || account.email || 'kh_member',
            })
          : await this.zaloPayService.createOrder({
              orderId: orderRefId,
              targetType: 'subscription',
              amount: quote.payable_amount,
              description: `${modeLabel} ${plan.name} #${orderRefId.slice(0, 8)}`,
              appUser: account.username || account.email || 'kh_member',
            });

        const scopedIdemKey = idempotencyKey?.trim()
          ? `${accountId}:${idempotencyKey.trim()}`
          : null;

        const { savedSub, savedPayment } = await this.dataSource.transaction(
          async (manager) => {
            // Fallback PostgreSQL Advisory Lock nếu Redis tạm thời mất kết nối
            if (isFallback) {
              const lockRes = await manager.query(
                'SELECT pg_try_advisory_xact_lock(hashtext($1)) AS locked',
                [lockKey],
              );
              if (!lockRes?.[0]?.locked) {
                throw new BadRequestException(
                  'Giao dịch đang được xử lý đồng thời, vui lòng đợi giây lát.',
                );
              }
            }

            // Hủy các đơn subscription pending_payment cũ của cùng account để tránh rác phiên chờ
            const stalePendings = await manager.find(UserSubscription, {
              where: {
                account_id: accountId,
                status: SubscriptionStatus.PENDING_PAYMENT,
              },
            });

            for (const oldPending of stalePendings) {
              oldPending.status = SubscriptionStatus.CANCELLED;
              oldPending.cancelled_at = new Date();
              oldPending.cancel_reason = 'Thay thế bởi phiên thanh toán gói mới';
              await manager.save(UserSubscription, oldPending);

              await manager
                .createQueryBuilder()
                .update(Payment)
                .set({ status: PaymentStatus.CANCELLED })
                .where(
                  'subscription_id = :subId AND status = :pendingStatus',
                  {
                    subId: oldPending.id,
                    pendingStatus: PaymentStatus.PENDING,
                  },
                )
                .execute();
            }

            const newSub = manager.create(UserSubscription, {
              id: orderRefId,
              account_id: accountId,
              plan_id: plan.id,
              tier: plan.tier,
              status: SubscriptionStatus.PENDING_PAYMENT,
              expires_hold_at: expiresAt,
              current_period_start: null,
              current_period_end: null,
              cancel_at_period_end: false,
            });
            const persistedSub = await manager.save(UserSubscription, newSub);
            persistedSub.plan = plan;

            const payment = manager.create(Payment, {
              target_type: PaymentTargetType.SUBSCRIPTION,
              account_id: accountId,
              booking_id: null,
              subscription_id: persistedSub.id,
              idempotency_key: scopedIdemKey,
              payment_link_id: paymentOrder.orderCode,
              amount: quote.payable_amount,
              status: PaymentStatus.PENDING,
              metadata: {
                provider: paymentOrder.provider,
                bank_info: paymentOrder.bankInfo || null,
                checkout_mode: quote.mode,
                plan_code: plan.code,
                plan_name: plan.name,
                plan_tier: plan.tier,
                duration_days: plan.duration_days,
                base_price: quote.base_price,
                prorated_credit: quote.prorated_credit,
                unused_days: quote.unused_days,
                previous_subscription_id: quote.current_subscription_id,
              },
            });
            const persistedPayment = await manager.save(Payment, payment);

            return { savedSub: persistedSub, savedPayment: persistedPayment };
          },
        );

        const response: CheckoutSubscriptionResult = {
          subscription: savedSub,
          payment_id: savedPayment.id,
          payment_url: paymentOrder.orderUrl,
          qr_code_url: paymentOrder.qrCodeUrl,
          qr_type: paymentOrder.qrType,
          payment_provider: paymentOrder.provider,
          order_code: paymentOrder.orderCode,
          bank_info: paymentOrder.bankInfo,
          app_trans_id: paymentOrder.orderCode,
          expires_at: expiresAt,
          pricing: {
            mode: quote.mode,
            base_price: quote.base_price,
            prorated_credit: quote.prorated_credit,
            unused_days: quote.unused_days,
            payable_amount: quote.payable_amount,
            estimated_period_end: quote.estimated_period_end,
          },
        };

        await this.redisLock.saveIdempotency(
          'sub_checkout',
          accountId,
          idempotencyKey,
          { planId },
          response,
          HOLD_MINUTES * 60,
        );

        return response;
      },
    );
  }

  /**
   * Kích hoạt Gói Thuê Bao nguyên tử (ACID + Pessimistic Write Lock) từ Webhook Callback (SePay VietQR / ZaloPay).
   * Xử lý đầy đủ cả 3 kịch bản: Mua mới (NEW), Gia hạn cộng dồn (EXTEND) và Nâng cấp giữa kỳ (UPGRADE).
   */
  async fulfillSubscriptionPayment(
    paymentId: string,
    transactionId: string,
  ): Promise<{ activated: UserSubscription; mode: CheckoutMode }> {
    const result = await this.dataSource.transaction(async (manager) => {
      // 1. Khóa dòng Payment chống race condition khi Webhook bắn lặp
      const lockedPayment = await manager
        .createQueryBuilder(Payment, 'p')
        .setLock('pessimistic_write')
        .where('p.id = :id', { id: paymentId })
        .getOne();

      if (!lockedPayment || !lockedPayment.subscription_id) {
        throw new NotFoundException(
          'Không tìm thấy bản ghi thanh toán gói thuê bao',
        );
      }

      const targetSub = await manager
        .createQueryBuilder(UserSubscription, 'us')
        .setLock('pessimistic_write')
        .where('us.id = :subId', { subId: lockedPayment.subscription_id })
        .getOne();

      if (!targetSub) {
        throw new NotFoundException('Không tìm thấy đơn thuê bao liên kết');
      }

      const plan = await manager.findOneBy(SubscriptionPlan, {
        id: targetSub.plan_id,
      });
      if (!plan) {
        throw new NotFoundException('Không tìm thấy cấu hình gói thuê bao');
      }

      // Idempotency ở tầng DB: nếu đã kích hoạt trước đó thì trả về ngay
      if (
        lockedPayment.status === PaymentStatus.PAID &&
        (targetSub.status === SubscriptionStatus.ACTIVE ||
          targetSub.status === SubscriptionStatus.SUPERSEDED)
      ) {
        targetSub.plan = plan;
        return {
          activated: targetSub,
          mode: (lockedPayment.metadata?.checkout_mode as CheckoutMode) || 'NEW',
          alreadyProcessed: true,
          blockedDowngrade: false,
        };
      }

      // 2. Khóa bản ghi ACTIVE hiện tại (nếu có) của user để chuyển đổi nguyên tử
      const existingActive = await manager
        .createQueryBuilder(UserSubscription, 'cur')
        .setLock('pessimistic_write')
        .where('cur.account_id = :accId AND cur.status = :activeStatus', {
          accId: targetSub.account_id,
          activeStatus: SubscriptionStatus.ACTIVE,
        })
        .getOne();

      const now = new Date();
      const addMs = plan.duration_days * MS_PER_DAY;
      const isExistingStillValid = Boolean(
        existingActive &&
          existingActive.current_period_end &&
          new Date(existingActive.current_period_end).getTime() > now.getTime(),
      );

      let resolvedMode: CheckoutMode = 'NEW';
      let periodStart = now;
      let periodEnd = new Date(now.getTime() + addMs);

      if (isExistingStillValid && existingActive) {
        const curRank = TIER_RANK[existingActive.tier] ?? 0;
        const newRank = TIER_RANK[plan.tier] ?? 0;

        // Chặn hạ cấp ngoài ý muốn nếu nhận webhook trễ của đơn gói thấp sau khi user đã nâng cấp gói cao hơn
        if (newRank < curRank) {
          this.logger.warn(
            `[Subscriptions] Chặn hạ cấp khi nhận thanh toán trễ (${plan.tier}) trong lúc gói ${existingActive.tier} đang hoạt động (sub=${targetSub.id}).`,
          );

          lockedPayment.status = PaymentStatus.PAID;
          lockedPayment.paid_at = now;
          lockedPayment.transaction_id = String(transactionId);
          lockedPayment.metadata = {
            ...(lockedPayment.metadata || {}),
            fulfilled_mode: 'BLOCKED_DOWNGRADE',
            blocked_reason: 'HIGHER_TIER_ALREADY_ACTIVE',
            active_tier: existingActive.tier,
          };
          await manager.save(Payment, lockedPayment);

          if (targetSub.status === SubscriptionStatus.PENDING_PAYMENT) {
            targetSub.status = SubscriptionStatus.CANCELLED;
            targetSub.cancelled_at = now;
            targetSub.expires_hold_at = null;
            targetSub.cancel_reason =
              'Thanh toán trễ khi tài khoản đã có gói hạng cao hơn đang hoạt động';
            await manager.save(UserSubscription, targetSub);
          }

          return {
            activated: existingActive,
            mode: 'UPGRADE' as CheckoutMode,
            alreadyProcessed: true,
            blockedDowngrade: true,
            payment: lockedPayment,
            planName: plan.name,
          };
        }

        // Đóng gói cũ sang SUPERSEDED trước khi bật gói mới sang ACTIVE (tuân thủ Partial Unique Index)
        existingActive.status = SubscriptionStatus.SUPERSEDED;
        await manager.save(UserSubscription, existingActive);

        if (newRank === curRank) {
          // TIME-STACKING: Cộng nối tiếp ngày vào sau current_period_end cũ
          resolvedMode = 'EXTEND';
          periodStart = existingActive.current_period_start || now;
          periodEnd = new Date(
            new Date(existingActive.current_period_end!).getTime() + addMs,
          );
        } else {
          resolvedMode = 'UPGRADE';
        }
      } else if (existingActive) {
        existingActive.status = SubscriptionStatus.EXPIRED;
        await manager.save(UserSubscription, existingActive);
      }

      targetSub.status = SubscriptionStatus.ACTIVE;
      targetSub.tier = plan.tier;
      targetSub.current_period_start = periodStart;
      targetSub.current_period_end = periodEnd;
      targetSub.cancel_at_period_end = false;
      targetSub.expires_hold_at = null;
      targetSub.expiring_notified = false;
      const activatedSub = await manager.save(UserSubscription, targetSub);

      lockedPayment.status = PaymentStatus.PAID;
      lockedPayment.paid_at = now;
      lockedPayment.transaction_id = String(transactionId);
      lockedPayment.metadata = {
        ...(lockedPayment.metadata || {}),
        fulfilled_mode: resolvedMode,
        activated_period_end: activatedSub.current_period_end?.toISOString(),
      };
      await manager.save(Payment, lockedPayment);

      activatedSub.plan = plan;
      return {
        activated: activatedSub,
        mode: resolvedMode,
        alreadyProcessed: false,
        blockedDowngrade: false,
        payment: lockedPayment,
      };
    });

    if (result.blockedDowngrade) {
      this.eventEmitter.emit('admin.booking_alert', {
        type: 'SUBSCRIPTION_CONFLICT_REFUND',
        subscription_id: result.payment?.subscription_id,
        message: `Khách thanh toán trễ gói ${result.planName || ''} sau khi đã kích hoạt hạng cao hơn (${result.activated.tier.toUpperCase()}). Vui lòng kiểm tra đối soát/hoàn tiền.`,
      });
      return { activated: result.activated, mode: result.mode };
    }

    // Xóa ngay cache hạng cũ trên Redis để quyền lợi có hiệu lực tức thì
    await this.redisLock.invalidateTierCache(result.activated.account_id);

    if (!result.alreadyProcessed) {
      this.eventEmitter.emit('subscription.activated', {
        subscription: result.activated,
        mode: result.mode,
        payment: result.payment,
      });
    }

    return { activated: result.activated, mode: result.mode };
  }

  /**
   * Xem chi tiết trạng thái 1 đơn đăng ký gói (phục vụ Polling hoặc kiểm tra kết quả thanh toán)
   */
  async getSubscriptionOrderStatus(
    subscriptionId: string,
    account: Account,
    lang: RequestLang = 'vi',
  ) {
    const sub = await this.userSubRepo.findOne({
      where: { id: subscriptionId },
      relations: { plan: true },
    });
    if (!sub) {
      throw new NotFoundException(
        lang === 'en'
          ? 'Subscription order not found'
          : 'Không tìm thấy đơn đăng ký gói thuê bao',
      );
    }
    if (account.role !== Role.ADMIN && sub.account_id !== account.id) {
      throw new ForbiddenException(
        lang === 'en'
          ? 'You do not have permission to access this order'
          : 'Bạn không có quyền truy cập đơn này',
      );
    }

    const payment = await this.paymentRepo.findOne({
      where: { subscription_id: sub.id },
      order: { created_at: 'DESC' },
    });

    const localizedSub =
      sub.plan ? { ...sub, plan: this.localizePlan(sub.plan, lang) } : sub;

    return {
      subscription: localizedSub,
      payment,
      is_confirmed:
        sub.status === SubscriptionStatus.ACTIVE ||
        sub.status === SubscriptionStatus.SUPERSEDED ||
        payment?.status === PaymentStatus.PAID,
    };
  }

  /**
   * Hủy gia hạn cuối kỳ (cancel_at_period_end = true):
   * Khách hàng vẫn được giữ nguyên đặc quyền Plus/Pro đến hết ngày current_period_end đã thanh toán.
   */
  async cancelAtPeriodEnd(accountId: string, reason?: string) {
    const active = await this.findActiveSubscription(accountId);
    if (!active) {
      throw new BadRequestException(
        'Bạn hiện không có gói thuê bao nào đang hoạt động để hủy.',
      );
    }

    if (active.cancel_at_period_end) {
      return active;
    }

    active.cancel_at_period_end = true;
    active.cancelled_at = new Date();
    active.cancel_reason = reason?.trim() || 'Người dùng chủ động hủy gia hạn';
    const saved = await this.userSubRepo.save(active);

    this.eventEmitter.emit('subscription.cancelled', {
      subscription: saved,
    });

    return saved;
  }

  /**
   * Khôi phục lại gói đã bấm hủy khi vẫn còn trong thời hạn sử dụng
   */
  async resumeSubscription(accountId: string) {
    const active = await this.findActiveSubscription(accountId);
    if (!active) {
      throw new BadRequestException(
        'Gói thuê bao đã hết hạn hoặc không tồn tại, vui lòng đăng ký mới.',
      );
    }

    active.cancel_at_period_end = false;
    active.cancelled_at = null;
    active.cancel_reason = null;
    return this.userSubRepo.save(active);
  }

  // ==========================================
  // ADMIN METHODS
  // ==========================================

  async getAdminPlans() {
    return this.planRepo.find({
      order: { sort_order: 'ASC', created_at: 'ASC' },
    });
  }

  async createPlanByAdmin(dto: CreateSubscriptionPlanDto) {
    const normalizedCode = dto.code.trim().toUpperCase();
    const existing = await this.planRepo.findOne({
      where: { code: normalizedCode },
    });
    if (existing) {
      throw new BadRequestException(`Mã gói "${normalizedCode}" đã tồn tại`);
    }

    const plan = this.planRepo.create({
      ...dto,
      code: normalizedCode,
      description: dto.description ?? null,
      booking_discount_pct: dto.booking_discount_pct ?? 0,
      free_extra_frames: dto.free_extra_frames ?? 0,
      features: dto.features ?? [],
      is_active: dto.is_active ?? true,
      sort_order: dto.sort_order ?? 0,
    });
    return this.planRepo.save(plan);
  }

  async updatePlanByAdmin(planId: string, dto: UpdateSubscriptionPlanDto) {
    const plan = await this.planRepo.findOne({ where: { id: planId } });
    if (!plan) {
      throw new NotFoundException('Không tìm thấy gói thuê bao');
    }
    Object.assign(plan, dto);
    return this.planRepo.save(plan);
  }

  async getAdminSubscriptionAnalytics() {
    const [activeByTierRaw, revenueRaw, recentSubscribers] = await Promise.all([
      this.userSubRepo
        .createQueryBuilder('us')
        .select('us.tier', 'tier')
        .addSelect('COUNT(*)', 'count')
        .where('us.status = :status', { status: SubscriptionStatus.ACTIVE })
        .andWhere('us.current_period_end > NOW()')
        .groupBy('us.tier')
        .getRawMany<{ tier: SubscriptionTier; count: string }>(),
      this.paymentRepo
        .createQueryBuilder('p')
        .select('COUNT(*)', 'paid_orders')
        .addSelect('COALESCE(SUM(p.amount), 0)', 'total_revenue')
        .where('p.target_type = :type AND p.status = :status', {
          type: PaymentTargetType.SUBSCRIPTION,
          status: PaymentStatus.PAID,
        })
        .getRawOne<{ paid_orders: string; total_revenue: string }>(),
      this.userSubRepo.find({
        where: { status: SubscriptionStatus.ACTIVE },
        relations: { account: true, plan: true },
        order: { updated_at: 'DESC' },
        take: 20,
      }),
    ]);

    const activeCounts = {
      plus: 0,
      pro: 0,
      total_active: 0,
    };

    for (const row of activeByTierRaw) {
      const cnt = Number(row.count || 0);
      if (row.tier === SubscriptionTier.PLUS) activeCounts.plus = cnt;
      if (row.tier === SubscriptionTier.PRO) activeCounts.pro = cnt;
      activeCounts.total_active += cnt;
    }

    return {
      active_counts: activeCounts,
      paid_orders: Number(revenueRaw?.paid_orders || 0),
      total_subscription_revenue: Number(revenueRaw?.total_revenue || 0),
      recent_subscribers: recentSubscribers,
    };
  }
}
