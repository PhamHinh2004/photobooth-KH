import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from '../accounts/entities/account.entity';
import { AdminCustomersController } from './admin-customers.controller';
import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { Customer } from './entities/customer.entity';
import { PhotoSession } from './entities/photo-session.entity';
import { SessionResult } from '../../photobooth/session-results/entities/session-result.entity';
import { RoomParticipant } from '../../photobooth/rooms/entities/room-participant.entity';
import { Room } from '../../photobooth/rooms/entities/room.entity';

import { StorageModule } from '../../../infrastructure/storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Customer,
      Account,
      PhotoSession,
      SessionResult,
      RoomParticipant,
      Room,
    ]),
    StorageModule,
  ],
  controllers: [CustomersController, AdminCustomersController],
  providers: [CustomersService],
  exports: [CustomersService, TypeOrmModule],
})
export class CustomersModule {}
