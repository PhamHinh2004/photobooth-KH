import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Notification } from './entities/notification.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Post } from '../../social/posts/entities/post.entity';
import { Comment } from '../../social/comments/entities/comment.entity';
import { Room } from '../../photobooth/rooms/entities/room.entity';
import { RoomParticipant } from '../../photobooth/rooms/entities/room-participant.entity';
import { NotificationsService } from './notifications.service';
import { NotificationsController } from './notifications.controller';
import { NotificationGateway } from './notifications.gateway';
import { NotificationListener } from './notifications.listener';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Notification,
      Account,
      Post,
      Comment,
      Room,
      RoomParticipant,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret'),
      }),
    }),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationGateway,
    NotificationListener,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
