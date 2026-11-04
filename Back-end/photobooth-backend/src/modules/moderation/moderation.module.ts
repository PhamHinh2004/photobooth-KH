import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Comment } from '../comments/entities/comment.entity';
import { Post } from '../posts/entities/post.entity';
import { AdminModerationQueueController } from './admin-moderation.controller';
import { ContentReportsController } from './moderation.controller';
import { ContentReport } from './entities/content-report.entity';
import { ModerationService } from './moderation.service';

@Module({
  imports: [TypeOrmModule.forFeature([ContentReport, Post, Comment])],
  controllers: [
    ContentReportsController,
    AdminModerationQueueController,
  ],
  providers: [ModerationService],
  exports: [ModerationService],
})
export class ModerationModule {}
