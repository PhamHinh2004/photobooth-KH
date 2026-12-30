import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Booking } from './entities/booking.entity';
import { BookingFrame } from './entities/booking-frame.entity';
import { BookingAddon } from './entities/booking-addon.entity';
import { Payment } from '../../payments/entities/payment.entity';
import { Refund } from '../../payments/entities/refund.entity';
import { Addon } from '../addons/entities/addon.entity';
import { Frame } from '../../photobooth/frames/entities/frame.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { UserSubscription } from '../subscriptions/entities/user-subscription.entity';
import { SessionResult } from '../../photobooth/session-results/entities/session-result.entity';
import { DriveExport } from '../../photobooth/drive-exports/entities/drive-export.entity';

import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { BookingsGateway } from './bookings.gateway';
import { BookingsSchedulerService } from './bookings-scheduler.service';
import { BookingsListener } from './bookings.listener';
import { PaymentsModule } from '../../payments/payments.module';
import { NotificationsModule } from '../../engagement/notifications/notifications.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { AddonsModule } from '../addons/addons.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Booking,
      BookingFrame,
      BookingAddon,
      Payment,
      Refund,
      Addon,
      Frame,
      Account,
      UserSubscription,
      SessionResult,
      DriveExport,
    ]),
    PaymentsModule,
    NotificationsModule,
    AddonsModule,
    forwardRef(() => SubscriptionsModule),
  ],
  controllers: [BookingsController],
  providers: [
    BookingsService,
    BookingsGateway,
    BookingsSchedulerService,
    BookingsListener,
  ],
  exports: [BookingsService, PaymentsModule],
})
export class BookingsModule {}
