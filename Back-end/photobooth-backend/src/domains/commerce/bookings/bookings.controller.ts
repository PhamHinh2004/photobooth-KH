import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { CalculatePriceDto } from './dto/calculate-price.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { QueryBookingDto } from './dto/query-booking.dto';
import { UpdateBookingStatusDto } from './dto/update-booking-status.dto';
import { ProcessRefundDto } from './dto/process-refund.dto';
import { AddBookingFrameDto, SetBookingFramesDto } from './dto/set-booking-frames.dto';

import { JwtAuthGuard } from '../../../core/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../../../core/guards/optional-jwt-auth.guard';
import { RolesGuard } from '../../../core/guards/roles.guard';
import { resolveRequestLang } from '../../../core/utils/request-lang.util';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Roles } from '../../../core/decorators/roles.decorator';
import { Public } from '../../../core/decorators/public.decorator';
import { Role } from '../../../core/enums/role.enum';
import { Account } from '../../identity/accounts/entities/account.entity';

@ApiTags('Bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  /**
   * Lấy bảng giá Booking động hiện hành (đơn giá giờ, ưu đãi đặt sớm, phí di chuyển theo khu vực)
   */
  @Public()
  @Get('pricing-config')
  @ApiOperation({ summary: 'Lấy cấu hình bảng giá Booking động (từ bảng addon)' })
  async getPricingConfig() {
    return this.bookingsService.getBookingPricingConfig();
  }

  /**
   * Tính toán chi phí dự kiến trước khi đặt lịch (tự động áp dụng ưu đãi VIP nếu khách đang đăng nhập)
   */
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Post('calculate-price')
  @ApiOperation({ summary: 'Tính toán chi tiết bảng giá (thời lượng, frame, phí di chuyển, ưu đãi VIP Pro)' })
  async calculatePrice(
    @Body() dto: CalculatePriceDto,
    @CurrentUser() user?: { id?: string } | null,
  ) {
    return this.bookingsService.calculatePrice(dto, user?.id);
  }

  /**
   * Kiểm tra khung giờ có khả dụng hay không (kèm 30 phút setup trước & sau)
   */
  @Public()
  @Post('check-availability')
  @ApiOperation({ summary: 'Kiểm tra khung giờ có trống lịch (kèm buffer 30 phút)' })
  async checkAvailability(
    @Body() body: { start_at: string; end_at: string },
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.bookingsService.checkAvailability(
      body.start_at,
      body.end_at,
      resolveRequestLang(acceptLanguage),
    );
  }

  /**
   * Lấy danh sách khung giờ bận và đang giữ chỗ trong một ngày (Occupied Slots)
   */
  @Public()
  @Get('occupied-slots')
  @ApiOperation({ summary: 'Lấy các khung giờ bận và đang giữ chỗ trong ngày cho Calendar' })
  async getOccupiedSlots(
    @Query('date') date: string,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.bookingsService.getOccupiedSlots(
      date,
      resolveRequestLang(acceptLanguage),
    );
  }

  /**
   * Khách hàng tạo đơn đặt lịch mới và nhận mã VietQR thanh toán ZaloPay
   */
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post()
  @ApiOperation({ summary: 'Tạo đơn đặt lịch mới (giữ chỗ 15 phút) và trả về VietQR thanh toán ZaloPay' })
  async createBooking(
    @CurrentUser() account: Account,
    @Body() dto: CreateBookingDto,
  ) {
    return this.bookingsService.createBooking(account, dto);
  }

  /**
   * Lấy danh sách lịch đặt của khách hàng hiện tại
   */
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Get('my-bookings')
  @ApiOperation({ summary: 'Lấy danh sách các đơn đặt lịch của khách hàng hiện tại' })
  async getMyBookings(
    @CurrentUser() account: Account,
    @Query() query: QueryBookingDto,
  ) {
    return this.bookingsService.getMyBookings(account, query);
  }

  /**
   * Tạo lại link/mã VietQR ZaloPay cho đơn PENDING_PAYMENT
   */
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post(':id/payment-url')
  @ApiOperation({ summary: 'Tạo lại link/mã VietQR thanh toán ZaloPay cho đơn đang chờ thanh toán' })
  async recreatePaymentUrl(
    @Param('id') bookingId: string,
    @CurrentUser() account: Account,
  ) {
    return this.bookingsService.recreatePaymentUrl(bookingId, account);
  }

  /**
   * Khách hàng hủy lịch chụp
   */
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Post(':id/cancel')
  @ApiOperation({ summary: 'Hủy đơn đặt lịch (tính tỷ lệ hoàn tiền theo chính sách thời gian)' })
  async cancelBooking(
    @Param('id') bookingId: string,
    @CurrentUser() account: Account,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingsService.cancelBooking(bookingId, account, dto);
  }

  /**
   * Xem chi tiết 1 đơn đặt lịch
   */
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết đơn đặt lịch (kèm frame, payment, refund)' })
  async getBookingDetail(
    @Param('id') bookingId: string,
    @CurrentUser() account: Account,
  ) {
    return this.bookingsService.getBookingDetail(bookingId, account);
  }

  /**
   * SePay Webhook Callback (Server-to-Server - ACB VietQR)
   * Xác thực qua Header "Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>"
   */
  @Public()
  @Post('payment/sepay-webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Webhook Callback từ SePay xác nhận chuyển khoản VietQR ACB (Server-to-Server)' })
  async sepayWebhook(
    @Body() body: Record<string, any>,
    @Headers('authorization') authorization?: string,
  ) {
    return this.bookingsService.processSePayWebhook(body, authorization);
  }

  /**
   * ZaloPay Webhook Callback (Server-to-Server)
   * Nguồn sự thật duy nhất xác nhận tiền về và kích hoạt CONFIRMED cho đơn ZaloPay
   */
  @Public()
  @Post('payment/zalopay-callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Webhook Callback từ ZaloPay xác nhận thanh toán (Server-to-Server)' })
  async zalopayCallback(@Body() body: any) {
    return this.bookingsService.processZaloPayCallback(body);
  }

  /**
   * Giả lập thanh toán thành công trong môi trường Sandbox (Dành cho Developer/Admin Test)
   * Kích hoạt toàn bộ luồng Webhook xác thực chữ ký key2 và chuyển đơn sang CONFIRMED
   */
  @Public()
  @Post('payment/zalopay-simulate-success')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mô phỏng Webhook ZaloPay thanh toán thành công cho đơn test Sandbox' })
  async zalopaySimulateSuccess(@Body('bookingId') bookingId: string) {
    return this.bookingsService.simulateZaloPaySuccess(bookingId);
  }

  // ==========================================
  // ADMIN ROUTES (Chỉ Admin)
  // ==========================================

  /**
   * Admin: Danh sách toàn bộ đơn đặt lịch
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/all')
  @ApiOperation({ summary: 'Admin: Danh sách toàn bộ đơn đặt lịch với bộ lọc' })
  async getAllBookingsForAdmin(@Query() query: QueryBookingDto) {
    return this.bookingsService.getAllBookingsForAdmin(query);
  }

  /**
   * Admin: Thống kê số lượng booking theo trạng thái
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/stats')
  @ApiOperation({ summary: 'Admin: Thống kê số lượng đơn đặt lịch theo trạng thái' })
  async getAdminBookingStats() {
    return this.bookingsService.getAdminBookingStats();
  }

  /**
   * Admin: Danh sách giao dịch thanh toán (Transactions)
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/transactions')
  @ApiOperation({ summary: 'Admin: Danh sách giao dịch thanh toán và thống kê dòng tiền' })
  async getAllTransactionsForAdmin(@Query() query: any) {
    return this.bookingsService.getAllTransactionsForAdmin(query);
  }

  /**
   * Admin: Thông tin Merchant cổng thanh toán & đối soát
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/merchant')
  @ApiOperation({ summary: 'Admin: Thông tin cấu hình Merchant ZaloPay & đối soát doanh thu' })
  async getMerchantOverviewForAdmin() {
    return this.bookingsService.getMerchantOverviewForAdmin();
  }

  /**
   * Admin: Cập nhật trạng thái sự kiện hoặc đánh dấu bàn giao album
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Patch('admin/:id/status')
  @ApiOperation({ summary: 'Admin: Cập nhật trạng thái đơn (in_progress, completed...) hoặc giao album' })
  async updateStatusByAdmin(
    @Param('id') bookingId: string,
    @CurrentUser() adminAccount: Account,
    @Body() dto: UpdateBookingStatusDto,
  ) {
    return this.bookingsService.updateStatusByAdmin(bookingId, adminAccount, dto);
  }

  /**
   * Admin: Cập nhật (thay thế & sắp xếp) danh sách frame cho một ca booking
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Put('admin/:id/frames')
  @ApiOperation({ summary: 'Admin: Gắn / sắp xếp danh sách frame cho một ca booking' })
  async setBookingFramesByAdmin(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @CurrentUser() adminAccount: Account,
    @Body() dto: SetBookingFramesDto,
  ) {
    return this.bookingsService.setBookingFramesByAdmin(bookingId, adminAccount, dto);
  }

  /**
   * Admin: Gắn thêm 1 frame vào ca booking
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post('admin/:id/frames')
  @ApiOperation({ summary: 'Admin: Gắn thêm một frame vào ca booking' })
  async addBookingFrameByAdmin(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @CurrentUser() adminAccount: Account,
    @Body() dto: AddBookingFrameDto,
  ) {
    return this.bookingsService.addBookingFrameByAdmin(bookingId, adminAccount, dto);
  }

  /**
   * Admin: Gỡ 1 frame khỏi ca booking
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Delete('admin/:id/frames/:frameId')
  @ApiOperation({ summary: 'Admin: Gỡ một frame khỏi ca booking' })
  async removeBookingFrameByAdmin(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @Param('frameId', ParseUUIDPipe) frameId: string,
    @CurrentUser() adminAccount: Account,
  ) {
    return this.bookingsService.removeBookingFrameByAdmin(bookingId, frameId, adminAccount);
  }

  /**
   * Admin: Lấy cấu hình Booth (thông tin booking + danh sách frame đầy đủ + thống kê)
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/:id/booth')
  @ApiOperation({ summary: 'Admin: Lấy thông tin cấu hình màn hình Booth cho booking' })
  async getBookingBooth(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @CurrentUser() adminAccount: Account,
  ) {
    return this.bookingsService.getBookingBooth(bookingId, adminAccount);
  }

  /**
   * Admin: Bắt đầu ca chụp Booth cho booking (chuyển confirmed -> in_progress nếu hợp lệ)
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post('admin/:id/booth/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin: Bắt đầu ca chụp Booth cho booking' })
  async startBookingBooth(
    @Param('id', ParseUUIDPipe) bookingId: string,
    @CurrentUser() adminAccount: Account,
  ) {
    return this.bookingsService.startBookingBooth(bookingId, adminAccount);
  }

  /**
   * Admin: Lấy danh sách các phiên đã chụp của một ca booking
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/:id/sessions')
  @ApiOperation({ summary: 'Admin: Lấy danh sách ảnh/video/gif đã chụp trong ca booking' })
  async getBookingSessionsForAdmin(@Param('id', ParseUUIDPipe) bookingId: string) {
    return this.bookingsService.getBookingSessionsForAdmin(bookingId);
  }

  /**
   * Admin: Xem danh sách các yêu cầu hoàn tiền
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Get('admin/refunds')
  @ApiOperation({ summary: 'Admin: Danh sách các yêu cầu hoàn tiền đang chờ xử lý' })
  async getAllRefundsForAdmin() {
    return this.bookingsService.getAllRefundsForAdmin();
  }

  /**
   * Admin: Xử lý duyệt hoặc từ chối yêu cầu hoàn tiền
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post('admin/refunds/:id/process')
  @ApiOperation({ summary: 'Admin: Xử lý hoàn tiền (Processed hoặc Rejected)' })
  async processRefundByAdmin(
    @Param('id') refundId: string,
    @CurrentUser() adminAccount: Account,
    @Body() dto: ProcessRefundDto,
  ) {
    return this.bookingsService.processRefundByAdmin(refundId, adminAccount, dto);
  }
}
