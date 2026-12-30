import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, LessThanOrEqual, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';

import {
  SubscriptionStatus,
  UserSubscription,
} from './entities/user-subscription.entity';
import { Payment, PaymentStatus } from '../../payments/entities/payment.entity';
import { RedisLockService } from '../../../infrastructure/redis/redis-lock.service';

@Injectable()
export class SubscriptionsSchedulerService {
  private readonly logger = new Logger(SubscriptionsSchedulerService.name);

  constructor(
    @InjectRepository(UserSubscription)
    private readonly userSubRepo: Repository<UserSubscription>,
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
    private readonly redisLock: RedisLockService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Chạy mỗi phút:
   * 1. Thu hồi các phiên chờ thanh toán gói thuê bao quá 15 phút (PENDING_PAYMENT -> CANCELLED)
   * 2. Hạ cấp tự động các gói ACTIVE đã chạm mốc current_period_end (ACTIVE -> EXPIRED) và xóa cache Redis
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleSubscriptionLifecycleTick() {
    const now = new Date();

    try {
      // 1. Dọn các đơn chờ thanh toán quá 15 phút
      const staleHolds = await this.userSubRepo.find({
        where: {
          status: SubscriptionStatus.PENDING_PAYMENT,
          expires_hold_at: LessThan(now),
        },
      });

      for (const hold of staleHolds) {
        hold.status = SubscriptionStatus.CANCELLED;
        hold.cancelled_at = now;
        hold.cancel_reason = 'Quá hạn 15 phút chờ thanh toán';
        await this.userSubRepo.save(hold);

        await this.paymentRepo
          .createQueryBuilder()
          .update(Payment)
          .set({ status: PaymentStatus.CANCELLED })
          .where('subscription_id = :subId AND status = :pending', {
            subId: hold.id,
            pending: PaymentStatus.PENDING,
          })
          .execute();
      }

      // 2. Hạ cấp các gói ACTIVE đã hết chu kỳ
      const dueSubscriptions = await this.userSubRepo.find({
        where: {
          status: SubscriptionStatus.ACTIVE,
          current_period_end: LessThanOrEqual(now),
        },
        relations: { plan: true },
      });

      if (dueSubscriptions.length > 0) {
        this.logger.log(
          `[SubscriptionsCron] Hạ cấp ${dueSubscriptions.length} gói thuê bao hết chu kỳ`,
        );
      }

      for (const sub of dueSubscriptions) {
        sub.status = SubscriptionStatus.EXPIRED;
        await this.userSubRepo.save(sub);
        await this.redisLock.invalidateTierCache(sub.account_id);

        this.eventEmitter.emit('subscription.expired', { subscription: sub });
      }
    } catch (err: any) {
      this.logger.error(
        `[SubscriptionsCron] Lỗi quét vòng đời gói thuê bao: ${err?.message}`,
        err?.stack,
      );
    }
  }

  /**
   * Chạy lúc 09:00 sáng hàng ngày: Nhắc khách hàng có gói sắp hết hạn trong vòng 3 ngày tới
   */
  @Cron('0 9 * * *')
  async handleExpiringSoonReminders() {
    try {
      const threeDaysLater = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      const expiringSubs = await this.userSubRepo.find({
        where: {
          status: SubscriptionStatus.ACTIVE,
          expiring_notified: false,
          current_period_end: LessThanOrEqual(threeDaysLater),
        },
        relations: { plan: true },
      });

      for (const sub of expiringSubs) {
        sub.expiring_notified = true;
        await this.userSubRepo.save(sub);
        this.eventEmitter.emit('subscription.expiring_soon', {
          subscription: sub,
        });
      }
    } catch (err: any) {
      this.logger.error(
        `[SubscriptionsCron] Lỗi gửi nhắc gia hạn gói: ${err?.message}`,
        err?.stack,
      );
    }
  }
}
