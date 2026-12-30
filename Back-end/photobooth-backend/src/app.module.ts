import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import appConfig from './core/config/app.config';
import databaseConfig from './core/config/database.config';
import jwtConfig from './core/config/jwt.config';
import mailConfig from './core/config/mail.config';
import r2Config from './core/config/r2.config';
import sepayConfig from './core/config/sepay.config';
import zalopayConfig from './core/config/zalopay.config';
import { CoreModule } from './core/core.module';

// Infrastructure
import { DatabaseModule } from './infrastructure/database/database.module';
import { RedisModule } from './infrastructure/redis/redis.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { MailModule } from './infrastructure/mail/mail.module';

// Domains — Identity
import { AuthModule } from './domains/identity/auth/auth.module';
import { AccountsModule } from './domains/identity/accounts/accounts.module';
import { CustomersModule } from './domains/identity/customers/customers.module';

// Domains — Payments
import { PaymentsModule } from './domains/payments/payments.module';

// Domains — Photobooth
import { FramesModule } from './domains/photobooth/frames/frames.module';
import { TypeStylesModule } from './domains/photobooth/type-styles/type-styles.module';
import { PhotosModule } from './domains/photobooth/photos/photos.module';
import { GifsModule } from './domains/photobooth/gifs/gifs.module';
import { RecordingsModule } from './domains/photobooth/recordings/recordings.module';
import { SessionResultsModule } from './domains/photobooth/session-results/session-results.module';
import { RoomsModule } from './domains/photobooth/rooms/rooms.module';
import { DriveExportsModule } from './domains/photobooth/drive-exports/drive-exports.module';

// Domains — Commerce
import { AddonsModule } from './domains/commerce/addons/addons.module';
import { BookingsModule } from './domains/commerce/bookings/bookings.module';
import { SubscriptionsModule } from './domains/commerce/subscriptions/subscriptions.module';

// Domains — Social
import { PostsModule } from './domains/social/posts/posts.module';
import { CommentsModule } from './domains/social/comments/comments.module';
import { ModerationModule } from './domains/social/moderation/moderation.module';
import { SocialModule } from './domains/social/realtime/social.module';

// Domains — Engagement
import { ChatboxModule } from './domains/engagement/chatbox/chatbox.module';
import { NotificationsModule } from './domains/engagement/notifications/notifications.module';

@Module({
  imports: [
    // Cấu hình env
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        appConfig,
        databaseConfig,
        jwtConfig,
        mailConfig,
        r2Config,
        zalopayConfig,
        sepayConfig,
      ],
      envFilePath: '.env',
    }),

    // Event Emitter global
    EventEmitterModule.forRoot(),

    // Background Scheduler Cron
    ScheduleModule.forRoot(),

    // Cross-cutting request lifecycle
    CoreModule,

    // Infrastructure
    DatabaseModule,
    RedisModule,
    StorageModule,
    MailModule,

    // Identity
    AuthModule,
    AccountsModule,
    CustomersModule,

    // Payments
    PaymentsModule,

    // Photobooth
    FramesModule,
    TypeStylesModule,
    PhotosModule,
    GifsModule,
    RecordingsModule,
    SessionResultsModule,
    RoomsModule,
    DriveExportsModule,

    // Commerce
    AddonsModule,
    BookingsModule,
    SubscriptionsModule,

    // Social
    PostsModule,
    CommentsModule,
    ModerationModule,
    SocialModule,

    // Engagement
    ChatboxModule,
    NotificationsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
