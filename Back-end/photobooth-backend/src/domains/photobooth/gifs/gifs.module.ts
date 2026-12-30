import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StorageModule } from '../../../infrastructure/storage/storage.module';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Gif } from './entities/gif.entity';
import { GifsController } from './gifs.controller';
import { GifsService } from './gifs.service';

@Module({
  imports: [TypeOrmModule.forFeature([Gif, Booking]), StorageModule],
  controllers: [GifsController],
  providers: [GifsService]
})
export class GifsModule {}
