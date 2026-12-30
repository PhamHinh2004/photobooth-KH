import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationsService } from '../../engagement/notifications/notifications.service';
import { NotificationType } from '../../engagement/notifications/entities/notification.entity';
import { UserSubscription } from './entities/user-subscription.entity';
import { CheckoutMode } from './subscriptions.service';

@Injectable()
export class SubscriptionsListener {
  private readonly logger = new Logger(SubscriptionsListener.name);

  constructor(private readonly notificationsService: NotificationsService) {}

  @OnEvent('subscription.activated')
  async handleSubscriptionActivated(payload: {
    subscription: UserSubscription;
    mode: CheckoutMode;
    payment?: any;
  }) {
    try {
      const { subscription, mode } = payload;
      const planName =
        subscription.plan?.name || `Gói ${subscription.tier.toUpperCase()}`;
      const endDateStr = subscription.current_period_end
        ? new Date(subscription.current_period_end).toLocaleDateString('vi-VN')
        : '';

      const actionTitle =
        mode === 'UPGRADE'
          ? `Nâng cấp thành công lên ${planName}!`
          : mode === 'EXTEND'
            ? `Gia hạn cộng dồn ${planName} thành công!`
            : `Kích hoạt ${planName} thành công!`;

      await this.notificationsService.create({
        recipient_account_id: subscription.account_id,
        actor_account_id: null,
        type: NotificationType.SUBSCRIPTION_ACTIVATED,
        title: actionTitle,
        message: `Tài khoản của bạn đã mở khóa toàn bộ đặc quyền hạng ${subscription.tier.toUpperCase()} đến hết ngày ${endDateStr}.`,
        entity_type: 'subscription',
        entity_id: subscription.id,
        action_url: '/capture',
      });
    } catch (err: any) {
      this.logger.error(
        `[SubscriptionsListener] Lỗi gửi thông báo kích hoạt gói: ${err?.message}`,
      );
    }
  }

  @OnEvent('subscription.cancelled')
  async handleSubscriptionCancelled(payload: {
    subscription: UserSubscription;
  }) {
    try {
      const { subscription } = payload;
      const endDateStr = subscription.current_period_end
        ? new Date(subscription.current_period_end).toLocaleDateString('vi-VN')
        : '';

      await this.notificationsService.create({
        recipient_account_id: subscription.account_id,
        actor_account_id: null,
        type: NotificationType.SUBSCRIPTION_CANCELLED,
        title: 'Đã ghi nhận hủy gia hạn gói thành viên',
        message: `Bạn vẫn tiếp tục sử dụng đầy đủ đặc quyền hạng ${subscription.tier.toUpperCase()} cho đến hết ngày ${endDateStr}.`,
        entity_type: 'subscription',
        entity_id: subscription.id,
        action_url: '/profile',
      });
    } catch (err: any) {
      this.logger.error(
        `[SubscriptionsListener] Lỗi gửi thông báo hủy gói: ${err?.message}`,
      );
    }
  }

  @OnEvent('subscription.expiring_soon')
  async handleExpiringSoon(payload: { subscription: UserSubscription }) {
    try {
      const { subscription } = payload;
      const endDateStr = subscription.current_period_end
        ? new Date(subscription.current_period_end).toLocaleDateString('vi-VN')
        : '';

      await this.notificationsService.create({
        recipient_account_id: subscription.account_id,
        actor_account_id: null,
        type: NotificationType.SUBSCRIPTION_EXPIRING_SOON,
        title: `Gói ${subscription.tier.toUpperCase()} sắp hết hạn`,
        message: `Gói thành viên của bạn sẽ hết hạn vào ngày ${endDateStr}. Gia hạn sớm sẽ được cộng dồn trọn vẹn số ngày còn lại!`,
        entity_type: 'subscription',
        entity_id: subscription.id,
        action_url: '/profile',
      });
    } catch (err: any) {
      this.logger.error(
        `[SubscriptionsListener] Lỗi gửi nhắc sắp hết hạn: ${err?.message}`,
      );
    }
  }

  @OnEvent('subscription.expired')
  async handleExpired(payload: { subscription: UserSubscription }) {
    try {
      const { subscription } = payload;
      await this.notificationsService.create({
        recipient_account_id: subscription.account_id,
        actor_account_id: null,
        type: NotificationType.SUBSCRIPTION_EXPIRED,
        title: `Gói thành viên ${subscription.tier.toUpperCase()} đã hết hạn`,
        message:
          'Tài khoản của bạn đã chuyển về hạng Free. Bạn có thể gia hạn bất cứ lúc nào để tiếp tục mở khóa kho Frame độc quyền.',
        entity_type: 'subscription',
        entity_id: subscription.id,
        action_url: '/profile',
      });
    } catch (err: any) {
      this.logger.error(
        `[SubscriptionsListener] Lỗi gửi thông báo hết hạn: ${err?.message}`,
      );
    }
  }
}
