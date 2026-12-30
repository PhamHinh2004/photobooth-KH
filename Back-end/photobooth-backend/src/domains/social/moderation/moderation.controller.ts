import { Body, Controller, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { CreateContentReportDto } from './dto/create-content-report.dto';
import { ModerationService } from './moderation.service';

@ApiTags('Content Moderation')
@ApiBearerAuth()
@Controller('content-reports')
export class ContentReportsController {
  constructor(private readonly moderationService: ModerationService) {}

  @Post()
  @ApiOperation({ summary: 'Báo cáo bài viết hoặc bình luận' })
  report(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateContentReportDto,
  ) {
    return this.moderationService.reportContent(dto, user.id);
  }
}
