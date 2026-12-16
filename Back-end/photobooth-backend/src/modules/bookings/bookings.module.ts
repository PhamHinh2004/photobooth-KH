import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Booking } from './entities/booking.entity';
import { BookingFrame } from './entities/booking-frame.entity';
import { BookingAddon } from './entities/booking-addon.entity';
import { Payment } from './entities/payment.entity';
import { Refund } from './entities/refund.entity';
import { Addon } from '../addons/entities/addon.entity';
import { Frame } from '../frames/entities/frame.entity';
import { Account } from '../accounts/entities/account.entity';
import { UserSubscription } from '../subscriptions/entities/user-subscription.entity';
import { SessionResult } from '../session-results/entities/session-result.entity';
import { DriveExport } from '../drive-exports/entities/drive-export.entity';

import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { BookingsGateway } from './bookings.gateway';
import { ZaloPayService } from './zalopay.service';
import { SePayService } from './payment-providers/sepay.service';
import { PaymentGatewayService } from './payment-providers/payment-gateway.service';
import { BookingsSchedulerService } from './bookings-scheduler.service';
import { BookingsListener } from './bookings.listener';
import { NotificationsModule } from '../notifications/notifications.module';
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
    NotificationsModule,
    AddonsModule,
    forwardRef(() => SubscriptionsModule),
  ],
  controllers: [BookingsController],
  providers: [
    BookingsService,
    BookingsGateway,
    ZaloPayService,
    SePayService,
    PaymentGatewayService,
    BookingsSchedulerService,
    BookingsListener,
  ],
  exports: [BookingsService, ZaloPayService, SePayService, PaymentGatewayService],
})
export class BookingsModule {}
