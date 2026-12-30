import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SubscriptionPlan } from './entities/subscription-plan.entity';
import { UserSubscription } from './entities/user-subscription.entity';
import { Payment } from '../../payments/entities/payment.entity';
import { Frame } from '../../photobooth/frames/entities/frame.entity';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsSchedulerService } from './subscriptions-scheduler.service';
import { SubscriptionsListener } from './subscriptions.listener';
import { SubscriptionsController } from './subscriptions.controller';
import { BookingsModule } from '../bookings/bookings.module';
import { PaymentsModule } from '../../payments/payments.module';
import { NotificationsModule } from '../../engagement/notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SubscriptionPlan,
      UserSubscription,
      Payment,
      Frame,
    ]),
    PaymentsModule,
    forwardRef(() => BookingsModule),
    NotificationsModule,
  ],
  controllers: [SubscriptionsController],
  providers: [
    SubscriptionsService,
    SubscriptionsSchedulerService,
    SubscriptionsListener,
  ],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
