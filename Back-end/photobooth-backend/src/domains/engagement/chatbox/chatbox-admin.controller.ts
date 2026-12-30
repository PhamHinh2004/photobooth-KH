import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../core/guards/jwt-auth.guard';
import { RolesGuard } from '../../../core/guards/roles.guard';
import { Roles } from '../../../core/decorators/roles.decorator';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Role } from '../../../core/enums/role.enum';
import { ChatboxService } from './chatbox.service';
import { AdminChatFilterDto, AdminSendMessageDto } from './dto/chat-message.dto';

@ApiTags('Admin Chat Management')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.STAFF)
@Controller('admin/chat')
export class ChatboxAdminController {
  constructor(private readonly chatboxService: ChatboxService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Lấy thống kê số lượng hội thoại hỗ trợ theo trạng thái' })
  getSummary(@CurrentUser() user: { id: string }) {
    return this.chatboxService.getAdminChatSummary(user.id);
  }

  @Get('sessions')
  @ApiOperation({ summary: 'Lấy danh sách các phiên chat chờ hỗ trợ hoặc đang xử lý' })
  getSessions(
    @Query() filter: AdminChatFilterDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.getAdminChatSessions(filter, user.id);
  }

  @Get('sessions/:id')
  @ApiOperation({ summary: 'Xem toàn bộ lịch sử tin nhắn của phiên chat, hồ sơ khách và booking' })
  getSessionDetail(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.getAdminSessionDetails(id, user.id);
  }

  @Post('sessions/:id/claim')
  @ApiOperation({ summary: 'Admin nhận phụ trách cuộc trò chuyện (Atomic Claim)' })
  claimSession(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.claimSession(id, user.id);
  }

  @Post('sessions/:id/release')
  @ApiOperation({ summary: 'Admin trả cuộc trò chuyện về lại hàng chờ' })
  releaseSession(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.releaseSession(id, user.id);
  }

  @Post('sessions/:id/resolve')
  @ApiOperation({ summary: 'Admin kết thúc tư vấn, trả phiên chat về mode AI' })
  resolveSession(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.resolveSession(id, user.id);
  }

  @Post('sessions/:id/messages')
  @ApiOperation({ summary: 'Admin gửi tin nhắn phản hồi tới khách hàng' })
  sendAdminMessage(
    @Param('id') id: string,
    @Body() dto: AdminSendMessageDto,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.sendAdminMessage(id, user.id, dto.message);
  }

  @Post('sessions/:id/read')
  @ApiOperation({ summary: 'Đánh dấu admin đã đọc tin nhắn mới nhất của phiên chat' })
  markRead(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.chatboxService.markSessionRead(id, user.id, true);
  }
}

