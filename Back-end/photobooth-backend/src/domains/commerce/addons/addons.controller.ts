import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AddonsService } from './addons.service';
import { CreateAddonDto } from './dto/create-addon.dto';
import { UpdateAddonDto } from './dto/update-addon.dto';
import { QueryAddonDto } from './dto/query-addon.dto';
import { Public } from '../../../core/decorators/public.decorator';
import { JwtAuthGuard } from '../../../core/guards/jwt-auth.guard';
import { RolesGuard } from '../../../core/guards/roles.guard';
import { Roles } from '../../../core/decorators/roles.decorator';
import { Role } from '../../../core/enums/role.enum';
import { resolveRequestLang } from '../../../core/utils/request-lang.util';

@ApiTags('Add-ons')
@Controller('addons')
export class AddonsController {
  constructor(private readonly addonsService: AddonsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Lấy danh sách dịch vụ Add-ons đang hiển thị cho trang đặt lịch' })
  async findPublic(@Headers('accept-language') acceptLanguage?: string) {
    return this.addonsService.findPublicActive(resolveRequestLang(acceptLanguage));
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN, Role.STAFF)
  @ApiBearerAuth()
  @Get('admin/all')
  @ApiOperation({ summary: 'Admin: Danh sách toàn bộ Add-ons kèm bộ lọc' })
  async findAllAdmin(@Query() query: QueryAddonDto) {
    return this.addonsService.findAllAdmin(query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Post('admin')
  @ApiOperation({ summary: 'Admin: Tạo mới dịch vụ Add-on' })
  async create(@Body() dto: CreateAddonDto) {
    return this.addonsService.create(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Patch('admin/:id')
  @ApiOperation({ summary: 'Admin: Cập nhật dịch vụ Add-on' })
  async update(@Param('id') id: string, @Body() dto: UpdateAddonDto) {
    return this.addonsService.update(id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiBearerAuth()
  @Delete('admin/:id')
  @ApiOperation({ summary: 'Admin: Xóa dịch vụ Add-on' })
  async remove(@Param('id') id: string) {
    return this.addonsService.remove(id);
  }
}
