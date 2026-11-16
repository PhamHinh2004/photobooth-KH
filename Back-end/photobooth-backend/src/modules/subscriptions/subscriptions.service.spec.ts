import { BadRequestException } from '@nestjs/common';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionPlan } from './entities/subscription-plan.entity';
import {
  SubscriptionStatus,
  UserSubscription,
} from './entities/user-subscription.entity';
import { SubscriptionTier } from '../../common/enums/subscription-tier.enum';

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
});
