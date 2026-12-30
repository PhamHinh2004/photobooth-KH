import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriveExport } from './entities/drive-export.entity';
import { DriveExportItem } from './entities/drive-export-item.entity';
import { AppSetting } from './entities/app-setting.entity';
import { Room } from '../rooms/entities/room.entity';
import { RoomParticipant } from '../rooms/entities/room-participant.entity';
import { SessionResult } from '../session-results/entities/session-result.entity';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { StorageModule } from '../../../infrastructure/storage/storage.module';
import { NotificationsModule } from '../../engagement/notifications/notifications.module';
import { MailModule } from '../../../infrastructure/mail/mail.module';
import { GoogleDriveClient } from './google-drive.client';
import { DriveExportsService } from './drive-exports.service';
import {
  DriveExportsController,
  InternalDriveCleanupController,
} from './drive-exports.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DriveExport,
      DriveExportItem,
      AppSetting,
      Room,
      RoomParticipant,
      SessionResult,
      Booking,
      Account,
    ]),
    StorageModule,
    NotificationsModule,
    MailModule,
  ],
  controllers: [DriveExportsController, InternalDriveCleanupController],
  providers: [GoogleDriveClient, DriveExportsService],
  exports: [DriveExportsService],
})
export class DriveExportsModule {}
