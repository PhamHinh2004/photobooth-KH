import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../../../infrastructure/storage/storage.module';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Recording } from './entities/recording.entity';
import { RecordingsController } from './recordings.controller';
import { RecordingsService } from './recordings.service';

@Module({
  imports: [TypeOrmModule.forFeature([Recording, Booking]), StorageModule],
  controllers: [RecordingsController],
  providers: [RecordingsService]
})
export class RecordingsModule {}
