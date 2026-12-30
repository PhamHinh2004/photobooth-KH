import { Public } from '../../../core/decorators/public.decorator';
import {
  Controller,
  Post,
  Get,
  Param,
  ParseUUIDPipe,
  Delete,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation } from '@nestjs/swagger';

import { OptionalJwtAuthGuard } from '../../../core/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Account } from '../../identity/accounts/entities/account.entity';
import { SessionResultsService } from './session-results.service';
import { CreateSessionResultDto } from './dto/create-session-result.dto';

@ApiTags('Session Results')
@Controller('session-results')
export class SessionResultsController {
  constructor(private readonly sessionResultsService: SessionResultsService) {}

  @Public()
  @Post()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Tạo SessionResult tổng hợp (lưu photo, recording, gif)',
  })
  create(
    @Body() dto: CreateSessionResultDto,
    @CurrentUser() currentUser?: Account | null,
  ) {
    return this.sessionResultsService.create(dto, currentUser);
  }

  @Get('booking/:bookingId')
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Lấy danh sách các lượt chụp của 1 booking (Admin hoặc chủ booking)',
  })
  findByBooking(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @CurrentUser() currentUser: Account,
  ) {
    return this.sessionResultsService.findByBooking(bookingId, currentUser);
  }

  @Get('account/:accountId')
  @ApiOperation({ summary: 'Lấy danh sách các lượt chụp của 1 account' })
  findByAccount(@Param('accountId') accountId: string) {
    return this.sessionResultsService.findByAccount(accountId);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Lấy chi tiết 1 SessionResult kèm các file liên quan',
  })
  findOne(@Param('id') id: string) {
    return this.sessionResultsService.findOne(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa SessionResult' })
  remove(@Param('id') id: string) {
    return this.sessionResultsService.remove(id);
  }
}
