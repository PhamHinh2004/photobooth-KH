import { Controller, Get, Res, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AppService, HealthCheckResult } from './app.service';
import { Public } from './common/decorators/public.decorator';

@ApiTags('Health')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Kiểm tra trạng thái server, Database, Redis và tài nguyên' })
  @ApiResponse({ status: 200, description: 'Server hoạt động bình thường' })
  @ApiResponse({ status: 503, description: 'Một hoặc nhiều dịch vụ cốt lõi (như Database) bị lỗi' })
  async getHealth(@Res({ passthrough: true }) res: Response): Promise<HealthCheckResult> {
    const health = await this.appService.getHealth();
    if (health.status === 'error') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return health;
  }
}
