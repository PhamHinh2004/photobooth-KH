import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Photo } from '../photos/entities/photo.entity';
import { SessionResult } from './entities/session-result.entity';
import { SessionResultsController } from './session-results.controller';
import { SessionResultsService } from './session-results.service';

@Module({
  imports: [TypeOrmModule.forFeature([SessionResult, Booking, Photo])],
  controllers: [SessionResultsController],
  providers: [SessionResultsService],
  exports: [SessionResultsService],
})
export class SessionResultsModule {}
