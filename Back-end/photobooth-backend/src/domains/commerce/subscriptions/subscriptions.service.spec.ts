import { BadRequestException } from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionPlan } from './entities/subscription-plan.entity';
import {
  SubscriptionStatus,
  UserSubscription,
} from './entities/user-subscription.entity';
import { SubscriptionTier } from '../../../core/enums/subscription-tier.enum';

describe('SubscriptionsService Billing Math (NEW, EXTEND Time-Stacking, UPGRADE Proration)', () => {
  let service: SubscriptionsService;

  const plus30dPlan: SubscriptionPlan = {
    id: '11111111-1111-1111-1111-111111111111',
    code: 'PLUS_30D',
    name: 'KH Plus Tháng',
    description: null,
    tier: SubscriptionTier.PLUS,
    duration_days: 30,
    price: 49000,
    booking_discount_pct: 0,
    free_extra_frames: 1,
    features: [],
    is_active: true,
    sort_order: 1,
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-01T00:00:00Z'),
  };

  const pro30dPlan: SubscriptionPlan = {
    id: '22222222-2222-2222-2222-222222222222',
    code: 'PRO_30D',
    name: 'KH Pro Tháng',
    description: null,
    tier: SubscriptionTier.PRO,
    duration_days: 30,
    price: 99000,
    booking_discount_pct: 5,
    free_extra_frames: 2,
    features: [],
    is_active: true,
    sort_order: 2,
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-01T00:00:00Z'),
  };

  beforeEach(() => {
    service = new SubscriptionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
  });

  it('tính đúng giá gốc cho khách hàng đăng ký mới (NEW)', () => {
    const now = new Date('2026-11-01T00:00:00Z');
    const quote = service.computeSubscriptionQuote(plus30dPlan, null, now);

    expect(quote.mode).toBe('NEW');
    expect(quote.payable_amount).toBe(49000);
    expect(quote.prorated_credit).toBe(0);
    expect(quote.estimated_period_end.toISOString()).toBe(
      new Date('2026-12-01T00:00:00Z').toISOString(),
    );
  });

  it('cộng dồn trọn vẹn số ngày còn lại khi gia hạn cùng hạng (EXTEND / Time-Stacking)', () => {
    const now = new Date('2026-11-10T00:00:00Z');
    const activePlus: UserSubscription = {
      id: 'sub-plus-1',
      account_id: 'acc-1',
      plan_id: plus30dPlan.id,
      plan: plus30dPlan,
      tier: SubscriptionTier.PLUS,
      status: SubscriptionStatus.ACTIVE,
      current_period_start: new Date('2026-11-01T00:00:00Z'),
      // Còn 6 ngày nữa mới hết hạn (16/11)
      current_period_end: new Date('2026-11-16T00:00:00Z'),
      cancel_at_period_end: false,
      cancelled_at: null,
      cancel_reason: null,
      expires_hold_at: null,
      expiring_notified: false,
      account: {} as any,
      created_at: now,
      updated_at: now,
    };

    const quote = service.computeSubscriptionQuote(plus30dPlan, activePlus, now);

    expect(quote.mode).toBe('EXTEND');
    expect(quote.payable_amount).toBe(49000);
    expect(quote.unused_days).toBe(6);
    // 16/11 + 30 ngày = 16/12 (36 ngày tổng cộng tính từ hôm nay 10/11)
    expect(quote.estimated_period_end.toISOString()).toBe(
      new Date('2026-12-16T00:00:00Z').toISOString(),
    );
  });

  it('khấu trừ chính xác tiền chưa sử dụng khi nâng cấp từ Plus lên Pro giữa kỳ (UPGRADE Proration)', () => {
    const now = new Date('2026-11-11T00:00:00Z');
    const activePlus: UserSubscription = {
      id: 'sub-plus-2',
      account_id: 'acc-1',
      plan_id: plus30dPlan.id,
      plan: plus30dPlan,
      tier: SubscriptionTier.PLUS,
      status: SubscriptionStatus.ACTIVE,
      current_period_start: new Date('2026-11-01T00:00:00Z'),
      // Đã dùng 10 ngày, còn đúng 20/30 ngày
      current_period_end: new Date('2026-12-01T00:00:00Z'),
      cancel_at_period_end: false,
      cancelled_at: null,
      cancel_reason: null,
      expires_hold_at: null,
      expiring_notified: false,
      account: {} as any,
      created_at: now,
      updated_at: now,
    };

    const quote = service.computeSubscriptionQuote(pro30dPlan, activePlus, now);

    // Khấu trừ: floor(49000 * (20 / 30)) = 32666đ -> phải trả: 99000 - 32666 = 66334đ
    expect(quote.mode).toBe('UPGRADE');
    expect(quote.unused_days).toBe(20);
    expect(quote.prorated_credit).toBe(32666);
    expect(quote.payable_amount).toBe(66334);
  });

  it('chặn hạ cấp trả phí ngay giữa kỳ khi đang còn hạn gói Pro cao hơn', () => {
    const now = new Date('2026-11-11T00:00:00Z');
    const activePro: UserSubscription = {
      id: 'sub-pro-1',
      account_id: 'acc-1',
      plan_id: pro30dPlan.id,
      plan: pro30dPlan,
      tier: SubscriptionTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      current_period_start: new Date('2026-11-01T00:00:00Z'),
      current_period_end: new Date('2026-12-01T00:00:00Z'),
      cancel_at_period_end: false,
      cancelled_at: null,
      cancel_reason: null,
      expires_hold_at: null,
      expiring_notified: false,
      account: {} as any,
      created_at: now,
      updated_at: now,
    };

    expect(() =>
      service.computeSubscriptionQuote(plus30dPlan, activePro, now),
    ).toThrow(BadRequestException);
  });

  it('bỏ qua cache idempotency nếu đơn pending cũ đã bị hủy và tạo lệnh SePay mới', async () => {
    const staleCached = {
      subscription: { id: 'sub-cancelled-1', status: SubscriptionStatus.PENDING_PAYMENT },
      order_code: 'KHSUBSTALE1111',
      payment_provider: 'sepay',
    };
    const invalidateIdempotency = jest.fn().mockResolvedValue(undefined);
    const redisLock = {
      checkIdempotency: jest.fn().mockResolvedValue(staleCached),
      invalidateIdempotency,
      withLock: jest.fn(async (_k: string, _ttl: number, _msg: string, work: any) =>
        work({ isFallback: false }),
      ),
      saveIdempotency: jest.fn().mockResolvedValue(undefined),
    };
    const userSubRepo = {
      findOne: jest
        .fn()
        .mockResolvedValueOnce({ id: 'sub-cancelled-1', status: SubscriptionStatus.CANCELLED })
        .mockResolvedValueOnce(null),
    };
    const planRepo = { findOne: jest.fn().mockResolvedValue(plus30dPlan) };
    const paymentGateway = {
      getActiveProviderName: jest.fn().mockReturnValue('sepay'),
      createOrder: jest.fn().mockResolvedValue({
        provider: 'sepay',
        orderCode: 'KHSUBFRESH2222',
        orderUrl: 'https://qr.sepay.vn/img?des=KHSUBFRESH2222',
        qrCodeUrl: 'https://qr.sepay.vn/img?des=KHSUBFRESH2222',
        qrType: 'image_url',
        bankInfo: {
          bank_code: 'ACB',
          bank_name: 'ACB',
          account_number: 'LOCSPAY000342537',
          account_name: 'DUONG THE KHANH',
          transfer_content: 'KHSUBFRESH2222',
          amount: 49000,
          qr_image_url: 'https://qr.sepay.vn/img?des=KHSUBFRESH2222',
        },
      }),
    };
    const dataSource = {
      transaction: jest.fn(async (cb: any) => {
        const manager = {
          find: jest.fn().mockResolvedValue([]),
          create: jest.fn((_cls: any, entity: any) => entity),
          save: jest.fn(async (_cls: any, entity: any) => ({ id: 'pay-new-1', ...entity })),
        };
        return cb(manager);
      }),
    };

    const checkoutService = new SubscriptionsService(
      planRepo as any,
      userSubRepo as any,
      {} as any,
      {} as any,
      redisLock as any,
      {} as any,
      { emit: jest.fn() } as any,
      dataSource as any,
      paymentGateway as any,
    );

    const res = await checkoutService.checkoutSubscription(
      { id: 'acc-1', username: 'khanh' } as any,
      plus30dPlan.id,
      'idem-key-1',
    );

    expect(invalidateIdempotency).toHaveBeenCalledWith('sub_checkout', 'acc-1', 'idem-key-1');
    expect(paymentGateway.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({ targetType: 'subscription', amount: 49000 }),
    );
    expect(res.payment_provider).toBe('sepay');
    expect(res.order_code).toBe('KHSUBFRESH2222');
    expect(res.idempotent_replayed).toBeUndefined();
  });

  it('chặn hạ cấp gói khi nhận webhook trễ của gói thấp hơn trong lúc gói Pro đang active', async () => {
    const lockedPayment: any = {
      id: 'pay-late-plus',
      subscription_id: 'sub-late-plus',
      status: 'pending',
      metadata: {},
    };
    const latePlusSub: any = {
      id: 'sub-late-plus',
      account_id: 'acc-1',
      plan_id: plus30dPlan.id,
      tier: SubscriptionTier.PLUS,
      status: SubscriptionStatus.PENDING_PAYMENT,
    };
    const activeProSub: any = {
      id: 'sub-active-pro',
      account_id: 'acc-1',
      plan_id: pro30dPlan.id,
      tier: SubscriptionTier.PRO,
      status: SubscriptionStatus.ACTIVE,
      current_period_end: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
    };

    const manager = {
      createQueryBuilder: jest
        .fn()
        .mockReturnValueOnce({
          setLock: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(lockedPayment),
        })
        .mockReturnValueOnce({
          setLock: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(latePlusSub),
        })
        .mockReturnValueOnce({
          setLock: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          getOne: jest.fn().mockResolvedValue(activeProSub),
        }),
      findOneBy: jest.fn().mockResolvedValue(plus30dPlan),
      save: jest.fn(async (_cls: any, entity: any) => entity),
    };

    const eventEmitter = { emit: jest.fn() };
    const redisLock = { invalidateTierCache: jest.fn() };
    const svc = new SubscriptionsService(
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      redisLock as any,
      {} as any,
      eventEmitter as any,
      { transaction: jest.fn(async (cb: any) => cb(manager)) } as any,
    );

    const out = await svc.fulfillSubscriptionPayment('pay-late-plus', 'SEPAY_999');

    expect(out.activated.id).toBe('sub-active-pro');
    expect(activeProSub.status).toBe(SubscriptionStatus.ACTIVE);
    expect(latePlusSub.status).toBe(SubscriptionStatus.CANCELLED);
    expect(lockedPayment.status).toBe('paid');
    expect(lockedPayment.metadata?.blocked_reason).toBe('HIGHER_TIER_ALREADY_ACTIVE');
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'admin.booking_alert',
      expect.objectContaining({ type: 'SUBSCRIPTION_CONFLICT_REFUND' }),
    );
    expect(redisLock.invalidateTierCache).not.toHaveBeenCalled();
  });
});
