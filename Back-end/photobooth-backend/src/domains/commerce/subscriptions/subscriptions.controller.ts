import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
  UseGuards,
  forwardRef,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { SubscriptionsService } from './subscriptions.service';
import {
  CancelSubscriptionDto,
  CheckoutSubscriptionDto,
} from './dto/checkout-subscription.dto';
import {
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
} from './dto/upsert-plan.dto';
import { JwtAuthGuard } from '../../../core/guards/jwt-auth.guard';
import { RolesGuard } from '../../../core/guards/roles.guard';
import { Roles } from '../../../core/decorators/roles.decorator';
import { Public } from '../../../core/decorators/public.decorator';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Role } from '../../../core/enums/role.enum';
import { Account } from '../../identity/accounts/entities/account.entity';
import { BookingsService } from '../bookings/bookings.service';
import { resolveRequestLang } from '../../../core/utils/request-lang.util';

@ApiTags('Subscriptions')
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly subscriptionsService: SubscriptionsService,
    @Inject(forwardRef(() => BookingsService))
    private readonly bookingsService: BookingsService,
  ) {}

  @Public()
  @Get('plans')
  @ApiOperation({
    summary: 'Lấy danh sách các gói thuê bao (Plus / Pro) đang mở bán',
  })
  async getPublicPlans(@Headers('accept-language') acceptLanguage?: string) {
    return this.subscriptionsService.getPublicPlans(
      resolveRequestLang(acceptLanguage),
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({
    summary: 'Xem hạng thành viên hiện tại, số ngày còn lại và lịch sử đăng ký',
  })
  async getMySubscription(
    @CurrentUser() account: Account,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.subscriptionsService.getMySubscriptionOverview(
      account.id!,
      resolveRequestLang(acceptLanguage),
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('preview-checkout')
  @ApiOperation({
    summary:
      'Tính thử chi phí đăng ký / gia hạn cộng dồn / khấu hao Proration khi nâng cấp gói',
  })
  async previewCheckout(
    @CurrentUser() account: Account,
    @Body() dto: CheckoutSubscriptionDto,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.subscriptionsService.previewCheckout(
      account.id!,
      dto.plan_id,
      resolveRequestLang(acceptLanguage),
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('checkout')
  @ApiHeader({
    name: 'x-idempotency-key',
    required: false,
    description:
      'Khóa định danh phiên thanh toán chống click lặp tuần tự (lưu Redis 15 phút)',
  })
  @ApiOperation({
    summary:
      'Khởi tạo giao dịch thanh toán (SePay VietQR / ZaloPay) cho gói thuê bao (bảo vệ bởi Redis Distributed Lock + Idempotency-Key)',
  })
  async checkout(
    @CurrentUser() account: Account,
    @Body() dto: CheckoutSubscriptionDto,
    @Headers('x-idempotency-key') idempotencyKey?: string,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.subscriptionsService.checkoutSubscription(
      account,
      dto.plan_id,
      idempotencyKey,
      resolveRequestLang(acceptLanguage),
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Get('orders/:id')
  @ApiOperation({
    summary: 'Kiểm tra trạng thái đơn đăng ký gói thuê bao (phục vụ Polling UI)',
  })
  async getOrderStatus(
    @Param('id') subscriptionId: string,
    @CurrentUser() account: Account,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.subscriptionsService.getSubscriptionOrderStatus(
      subscriptionId,
      account,
      resolveRequestLang(acceptLanguage),
    );
  }

  @Public()
  @Post(':id/simulate-success')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Giả lập Webhook ZaloPay (ký chuẩn HMAC-SHA256 key2) xác nhận thanh toán gói thuê bao trên Sandbox',
  })
  async simulateZaloPaySuccess(@Param('id') subscriptionId: string) {
    return this.bookingsService.simulateZaloPaySubscriptionSuccess(
      subscriptionId,
    );
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Hủy gia hạn gói thuê bao (cancel_at_period_end = true, giữ nguyên đặc quyền đến hết hạn)',
  })
  async cancelSubscription(
    @CurrentUser() account: Account,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptionsService.cancelAtPeriodEnd(account.id!, dto.reason);
  }

  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post('resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Khôi phục lại gói đã bấm hủy khi vẫn còn trong chu kỳ hiệu lực',
  })
  async resumeSubscription(@CurrentUser() account: Account) {
    return this.subscriptionsService.resumeSubscription(account.id!);
  }

  // ==========================================
  // ADMIN ENDPOINTS
  // ==========================================

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/analytics')
  @ApiOperation({
    summary: 'Admin: Thống kê tổng quan thuê bao Plus/Pro & tổng doanh thu gói',
  })
  async getAdminAnalytics() {
    return this.subscriptionsService.getAdminSubscriptionAnalytics();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/plans')
  @ApiOperation({ summary: 'Admin: Lấy toàn bộ cấu hình các gói thuê bao' })
  async getAdminPlans() {
    return this.subscriptionsService.getAdminPlans();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post('admin/plans')
  @ApiOperation({ summary: 'Admin: Tạo gói thuê bao mới' })
  async createPlan(@Body() dto: CreateSubscriptionPlanDto) {
    return this.subscriptionsService.createPlanByAdmin(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Patch('admin/plans/:id')
  @ApiOperation({ summary: 'Admin: Cập nhật giá / quyền lợi / trạng thái gói' })
  async updatePlan(
    @Param('id') planId: string,
    @Body() dto: UpdateSubscriptionPlanDto,
  ) {
    return this.subscriptionsService.updatePlanByAdmin(planId, dto);
  }
}
