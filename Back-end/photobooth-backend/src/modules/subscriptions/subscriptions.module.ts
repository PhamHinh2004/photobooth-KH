import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SubscriptionPlan } from './entities/subscription-plan.entity';
import { UserSubscription } from './entities/user-subscription.entity';
import { Payment } from '../bookings/entities/payment.entity';
import { Frame } from '../frames/entities/frame.entity';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsSchedulerService } from './subscriptions-scheduler.service';
import { SubscriptionsListener } from './subscriptions.listener';
import { SubscriptionsController } from './subscriptions.controller';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SubscriptionPlan,
      UserSubscription,
      Payment,
      Frame,
    ]),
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
