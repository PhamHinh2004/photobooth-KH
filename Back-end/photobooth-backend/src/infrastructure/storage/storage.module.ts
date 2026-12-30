import { Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { s3ClientProvider } from '../../core/config/s3.config';

@Module({
  providers: [StorageService, s3ClientProvider],
  exports: [StorageService],
})
export class StorageModule {}
