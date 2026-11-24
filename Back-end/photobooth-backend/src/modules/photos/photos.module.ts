import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../storage/storage.module';
import { FramesModule } from '../frames/frames.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { Booking } from '../bookings/entities/booking.entity';
import { BookingFrame } from '../bookings/entities/booking-frame.entity';
import { Photo } from './entities/photo.entity';
import { PhotosController } from './photos.controller';
import { PhotosService } from './photos.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Photo, Booking, BookingFrame]),
    StorageModule,
    FramesModule,
    SubscriptionsModule,
  ],
  controllers: [PhotosController],
  providers: [PhotosService],
  exports: [PhotosService],
})
export class PhotosModule {}
