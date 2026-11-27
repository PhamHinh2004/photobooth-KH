import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import jwtConfig from './config/jwt.config';
import mailConfig from './config/mail.config';
import r2Config from './config/r2.config';
import sepayConfig from './config/sepay.config';
import zalopayConfig from './config/zalopay.config';
import { DatabaseModule } from './database/database.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { AuthModule } from './modules/auth/auth.module';
import { CustomersModule } from './modules/customers/customers.module';
import { FramesModule } from './modules/frames/frames.module';
import { PhotosModule } from './modules/photos/photos.module';
import { StorageModule } from './modules/storage/storage.module';
import { GifsModule } from './modules/gifs/gifs.module';
import { RecordingsModule } from './modules/recordings/recordings.module';
import { SessionResultsModule } from './modules/session-results/session-results.module';
import { PostsModule } from './modules/posts/posts.module';
import { CommentsModule } from './modules/comments/comments.module';
import { SocialModule } from './modules/social/social.module';
import { RoomsModule } from './modules/rooms/rooms.module';
import { RedisModule } from './modules/redis/redis.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ChatboxModule } from './modules/chatbox/chatbox.module';
import { TypeStylesModule } from './modules/type-styles/type-styles.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { AddonsModule } from './modules/addons/addons.module';
import { ModerationModule } from './modules/moderation/moderation.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { MailModule } from './modules/mail/mail.module';
import { DriveExportsModule } from './modules/drive-exports/drive-exports.module';

@Module({
  imports: [
    // Cấu hình env
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, jwtConfig, mailConfig, r2Config, zalopayConfig, sepayConfig],
      envFilePath: '.env',
    }),

    // Event Emitter global
    EventEmitterModule.forRoot(),

    // Background Scheduler Cron
    ScheduleModule.forRoot(),

    // Database
    DatabaseModule,

    // Modules
    AuthModule,
    AccountsModule,
    CustomersModule,
    FramesModule,
    PhotosModule,
    StorageModule,
    GifsModule,
    RecordingsModule,
    SessionResultsModule,
    PostsModule,
    CommentsModule,
    SocialModule,
    RedisModule,
    RoomsModule,
    NotificationsModule,
    ChatboxModule,
    TypeStylesModule,
    BookingsModule,
    AddonsModule,
    ModerationModule,
    SubscriptionsModule,
    MailModule,
    DriveExportsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
