import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { RoomsService } from './rooms.service';
import { RoomsController } from './rooms.controller';
import { RoomGateway } from './room.gateway';
import { Room } from './entities/room.entity';
import { RoomParticipant } from './entities/room-participant.entity';
import { RoomSharedDocument } from './entities/room-shared-document.entity';
import { RoomFrameSelectionStore } from './room-frame-selection.store';
import { RoomCaptureStore } from './room-capture.store';
import { StorageModule } from '../../../infrastructure/storage/storage.module';
import { Photo } from '../photos/entities/photo.entity';
import { SessionResult } from '../session-results/entities/session-result.entity';
import { Frame } from '../frames/entities/frame.entity';
import { Recording } from '../recordings/entities/recording.entity';
import { Gif } from '../gifs/entities/gif.entity';
import { RedisModule } from '../../../infrastructure/redis/redis.module';
import { CustomersModule } from '../../identity/customers/customers.module';
import { SubscriptionsModule } from '../../commerce/subscriptions/subscriptions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Room, RoomParticipant, RoomSharedDocument, Photo, SessionResult, Frame, Recording, Gif]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret') || configService.get<string>('JWT_SECRET'),
      }),
      inject: [ConfigService],
    }),
    StorageModule,
    CustomersModule,
    RedisModule,
    SubscriptionsModule,
  ],
  controllers: [RoomsController],
  providers: [RoomsService, RoomGateway, RoomFrameSelectionStore, RoomCaptureStore],
  exports: [RoomsService],
})
export class RoomsModule {}
