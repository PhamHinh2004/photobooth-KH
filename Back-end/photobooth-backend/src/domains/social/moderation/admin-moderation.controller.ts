import {
  Controller,
  Body,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../core/decorators/roles.decorator';
import { Role } from '../../../core/enums/role.enum';
import { JwtAuthGuard } from '../../../core/guards/jwt-auth.guard';
import { RolesGuard } from '../../../core/guards/roles.guard';
import { ReviewContentDto } from './dto/review-content.dto';
import { ReportTargetType } from './entities/content-report.entity';
import { ModerationService } from './moderation.service';

@ApiTags('Admin / Content Moderation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
@Controller('admin/moderation')
export class AdminModerationQueueController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get('queue')
  @ApiOperation({ summary: 'Lấy danh sách bài viết và bình luận cần xem xét' })
  getQueue() {
    return this.moderationService.listQueue();
  }

  @Get('posts/:postId/comments')
  @ApiOperation({ summary: 'Lấy bình luận và báo cáo trên một bài viết' })
  getPostComments(@Param('postId', ParseUUIDPipe) postId: string) {
    return this.moderationService.listCommentsForPost(postId);
  }

  @Get('posts/:postId/evidence')
  @ApiOperation({ summary: 'Lấy tổng hợp bình luận, báo cáo và trạng thái kiểm duyệt của bài viết' })
  getPostEvidence(@Param('postId', ParseUUIDPipe) postId: string) {
    return this.moderationService.getPostEvidence(postId);
  }

  @Patch(':targetType/:targetId')
  @ApiOperation({ summary: 'Xác định nội dung có vi phạm hay không và cập nhật trạng thái hiển thị' })
  review(
    @Param('targetType', new ParseEnumPipe(ReportTargetType)) targetType: ReportTargetType,
    @Param('targetId', ParseUUIDPipe) targetId: string,
    @Body() dto: ReviewContentDto,
  ) {
    return this.moderationService.reviewContent(targetType, targetId, dto);
  }
}
