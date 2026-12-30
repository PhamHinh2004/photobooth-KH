import {
  Body,
  Controller,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../core/guards/jwt-auth.guard';
import { CreateContentReportDto } from './dto/create-content-report.dto';
import { ModerationService } from './moderation.service';

@ApiTags('Content Moderation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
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
