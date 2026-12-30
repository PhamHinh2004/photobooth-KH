import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Response } from 'express';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Public } from '../../../core/decorators/public.decorator';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { Roles } from '../../../core/decorators/roles.decorator';
import { Role } from '../../../core/enums/role.enum';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyRegistrationOtpDto } from './dto/verify-registration-otp.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Đăng ký tài khoản' })
  @ApiResponse({ status: 201, description: 'Đăng ký thành công' })
  @ApiResponse({ status: 409, description: 'Email/Username đã tồn tại' })
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('verify-registration-otp')
  @ApiOperation({ summary: 'Xác thực OTP đăng ký tài khoản' })
  async verifyRegistrationOtp(@Body() dto: VerifyRegistrationOtpDto) {
    return this.authService.verifyRegistrationOtp(dto);
  }

  @Public()
  @Post('resend-registration-otp')
  @ApiOperation({ summary: 'Gửi lại OTP đăng ký tài khoản' })
  async resendRegistrationOtp(@Body() dto: RegisterDto) {
    return this.authService.resendRegistrationOtp(dto);
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Đăng nhập (Trả về JWT accessToken)' })
  @ApiResponse({ status: 200, description: 'Đăng nhập thành công' })
  @ApiResponse({ status: 401, description: 'Sai email hoặc mật khẩu' })
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('logout')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đăng xuất' })
  @ApiResponse({ status: 200, description: 'Đăng xuất thành công' })
  async logout() {
    return this.authService.logout();
  }

  @Public()
  @Post('forgot-password')
  @ApiOperation({ summary: 'Gửi mã OTP đặt lại mật khẩu qua email' })
  @ApiResponse({
    status: 200,
    description: 'Nếu email tồn tại, mã OTP đã được gửi',
  })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('resend-forgot-password-otp')
  @ApiOperation({ summary: 'Gửi lại OTP quên mật khẩu' })
  async resendForgotPasswordOtp(@Body() dto: ForgotPasswordDto) {
    return this.authService.resendForgotPasswordOtp(dto);
  }

  @Public()
  @Post('verify-otp')
  @ApiOperation({ summary: 'Xác thực OTP đặt lại mật khẩu' })
  @ApiResponse({ status: 200, description: 'OTP hợp lệ và trả về reset token' })
  @ApiResponse({ status: 400, description: 'OTP không hợp lệ hoặc đã hết hạn' })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    return this.authService.verifyOtp(dto);
  }

  @Public()
  @Post('reset-password')
  @ApiOperation({ summary: 'Đặt mật khẩu mới sau khi xác thực OTP' })
  @ApiResponse({ status: 200, description: 'Đổi mật khẩu thành công' })
  @ApiResponse({
    status: 400,
    description: 'Reset token không hợp lệ hoặc đã hết hạn',
  })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Patch('change-password')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Đổi mật khẩu tài khoản đang đăng nhập' })
  @ApiBody({ type: ChangePasswordDto })
  @ApiResponse({
    status: 200,
    description: 'Đổi mật khẩu thành công',
    schema: { example: { message: 'Đổi mật khẩu thành công' } },
  })
  @ApiResponse({
    status: 400,
    description: 'Mật khẩu mới không đủ mạnh hoặc xác nhận không khớp',
  })
  @ApiResponse({
    status: 401,
    description: 'Chưa xác thực hoặc mật khẩu hiện tại không đúng',
  })
  @ApiResponse({
    status: 422,
    description: 'Mật khẩu mới không được giống mật khẩu cũ',
  })
  async changePassword(
    @CurrentUser() user: { id: string },
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Lấy thông tin tài khoản hiện tại (Yêu cầu JWT Token)',
  })
  @ApiResponse({ status: 200, description: 'Thông tin tài khoản hiện tại' })
  @ApiResponse({
    status: 401,
    description: 'Chưa xác thực hoặc Token không hợp lệ',
  })
  getMe(@CurrentUser() account: any) {
    return {
      id: account.id || '',
      email: account.email || '',
      name:
        account.customer?.fullName || account.username || account.email || '',
      avatarUrl: account.avatarUrl || account.customer?.image || null,
      role: account.role,
    };
  }

  @Get('accounts')
  @Roles(Role.ADMIN) // Chỉ cho phép ADMIN truy cập
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Lấy danh sách tài khoản (Yêu cầu JWT Token)' })
  @ApiResponse({ status: 200, description: 'Danh sách tài khoản' })
  @ApiResponse({
    status: 401,
    description: 'Chưa xác thực hoặc Token không hợp lệ',
  })
  getAccounts() {
    return this.authService.getAccounts();
  }

  // ==== GOOGLE ====
  @Public()
  @Get('google')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Đăng nhập bằng Google' })
  async googleAuth() {
    // Redirect sang Google
  }

  @Public()
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  @ApiOperation({ summary: 'Callback cho Google OAuth' })
  async googleAuthCallback(@Req() req: any, @Res() res: Response) {
    const tokens = await this.authService.validateOAuthLogin(req.user);
    this.redirectWithTokens(res, tokens);
  }

  // ==== FACEBOOK ====
  @Public()
  @Get('facebook')
  @UseGuards(AuthGuard('facebook'))
  @ApiOperation({ summary: 'Đăng nhập bằng Facebook' })
  async facebookAuth() {}

  @Public()
  @Get('facebook/callback')
  @UseGuards(AuthGuard('facebook'))
  @ApiOperation({ summary: 'Callback cho Facebook OAuth' })
  async facebookAuthCallback(@Req() req: any, @Res() res: Response) {
    const tokens = await this.authService.validateOAuthLogin(req.user);
    this.redirectWithTokens(res, tokens);
  }

  private redirectWithTokens(res: Response, tokens: { accessToken: string }) {
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') || 'http://localhost:5173';
    res.redirect(
      `${frontendUrl}/oauth-callback?accessToken=${tokens.accessToken}`,
    );
  }
}
