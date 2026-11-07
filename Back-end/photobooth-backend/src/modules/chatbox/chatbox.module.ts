import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Frame } from '../frames/entities/frame.entity';
import { Account } from '../accounts/entities/account.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { ChatSession } from './entities/chat-session.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { ChatboxController } from './chatbox.controller';
import { ChatboxAdminController } from './chatbox-admin.controller';
import { ChatboxService } from './chatbox.service';
import { AiProviderService } from './services/ai-provider.service';
import { PhotoboothKnowledgeService } from './services/photobooth-knowledge.service';
import { HandoffDetectorService } from './services/handoff-detector.service';
import { ChatGateway } from './chat.gateway';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Frame,
      ChatSession,
      ChatMessage,
      Account,
      Booking,
    ]),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret'),
      }),
    }),
  ],
  controllers: [ChatboxController, ChatboxAdminController],
  providers: [
    ChatboxService,
    AiProviderService,
    PhotoboothKnowledgeService,
    HandoffDetectorService,
    ChatGateway,
  ],
  exports: [ChatboxService, ChatGateway],
})
export class ChatboxModule {}
