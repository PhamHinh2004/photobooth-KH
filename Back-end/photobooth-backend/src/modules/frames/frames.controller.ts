import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { StorageService } from '../storage/storage.service';
import { CreateFrameDto } from './dto/create-frame.dto';
import { GetFramesQueryDto } from './dto/get-frames-query.dto';
import { AdminGetFramesQueryDto } from './dto/admin-get-frames-query.dto';
import { UpdateFrameDto } from './dto/update-frame.dto';
import { SessionTypeSupported } from './entities/frame.entity';
import { FramesService } from './frames.service';
import { TypeStylesService } from '../type-styles/type-styles.service';

@ApiTags('Frames')
@ApiBearerAuth()
@Controller('frames')
export class FramesController {
  constructor(
    private readonly storageService: StorageService,
    private readonly framesService: FramesService,
    private readonly typeStylesService: TypeStylesService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Tạo frame mới (upload ảnh + lưu layout_config)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', example: 'Sweet Moments' },
        aspect_ratio: { type: 'string', example: '1x4' },
        session_type_supported: { type: 'string', example: 'single' },
        sort_order: { type: 'number', example: 0 },
        type_style_id: { type: 'string', format: 'uuid' },
        layout_config: {
          type: 'string',
          example:
            '{"canvas_width":1024,"canvas_height":4128,"slots":[{"x":120,"y":506,"width":750,"height":784}]}',
        },
        file: { type: 'string', format: 'binary' },
      },
      required: ['name', 'layout_config', 'file'],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() dto: CreateFrameDto,
    @CurrentUser() user: { id: string },
  ) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn file frame để upload');
    }

    let layoutConfig = dto.layout_config as any;
    if (typeof dto.layout_config === 'string') {
      try {
        layoutConfig = JSON.parse(dto.layout_config);
      } catch {
        throw new BadRequestException('layout_config không đúng định dạng JSON');
      }
    }

    this.validateLayoutConfig(layoutConfig);

    if (dto.type_style_id) {
      await this.typeStylesService.findOne(dto.type_style_id);
    }

    const filenameParts = file.originalname.split('.');
    const ext = filenameParts.length > 1 ? filenameParts.pop()! : 'png';
    const imageUrl = await this.storageService.uploadFile('frames', file.buffer, ext);

    const created = await this.framesService.create({
      name: dto.name,
      image_url: imageUrl,
      thumbnail_url: imageUrl,
      width: layoutConfig.canvas_width,
      height: layoutConfig.canvas_height,
      aspect_ratio: dto.aspect_ratio,
      session_type_supported: dto.session_type_supported ?? SessionTypeSupported.BOTH,
      sort_order: dto.sort_order ?? 0,
      layout_config: layoutConfig,
      type_style_id: dto.type_style_id ?? null,
      created_by: user.id,
    });

    if (created.is_active) {
      this.eventEmitter.emit('frame.released', { frame: created, actorId: user.id });
    }

    return created;
  }

  @Get('admin/stats')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Thống kê tổng quan số liệu Frame cho Admin (tổng số, active, usage, avg rating)' })
  getFrameStatsForAdmin() {
    return this.framesService.getFrameStatsForAdmin();
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Lấy danh sách frame cho trang Admin (phân trang, lọc theo style, session, aspect ratio, trạng thái)' })
  findFramesForAdmin(@Query() query: AdminGetFramesQueryDto) {
    return this.framesService.findFramesForAdmin(query);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách frame public (dành cho khách hàng chọn khi chụp ảnh)' })
  findAll(@Query() query: GetFramesQueryDto) {
    return this.framesService.findAll(query);
  }

  @Get('aspect-ratio/:aspectRatio')
  @ApiOperation({ summary: 'Danh sách frame theo aspect ratio' })
  findByAspectRatio(
    @Param('aspectRatio') aspectRatio: string,
    @Query('name') name?: string,
  ) {
    return this.framesService.findByAspectRatio(aspectRatio, name);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết một frame theo id' })
  findOne(@Param('id') id: string) {
    return this.framesService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Cập nhật frame (hỗ trợ cập nhật thông tin metadata hoặc upload ảnh thay thế)' })
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(FileInterceptor('file'))
  async update(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UpdateFrameDto,
    @CurrentUser() user: { id: string },
  ) {
    const existing = await this.framesService.findOne(id);
    const updateData: any = {};

    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.aspect_ratio !== undefined) updateData.aspect_ratio = dto.aspect_ratio;
    if (dto.session_type_supported !== undefined)
      updateData.session_type_supported = dto.session_type_supported;
    if (dto.sort_order !== undefined) updateData.sort_order = dto.sort_order;
    if (dto.is_active !== undefined) updateData.is_active = dto.is_active;

    if (dto.type_style_id !== undefined) {
      if (dto.type_style_id) {
        await this.typeStylesService.findOne(dto.type_style_id);
        updateData.type_style_id = dto.type_style_id;
      } else {
        updateData.type_style_id = null;
      }
    }

    if (dto.layout_config !== undefined && dto.layout_config !== null) {
      let parsed = dto.layout_config;
      if (typeof dto.layout_config === 'string') {
        try {
          parsed = JSON.parse(dto.layout_config);
        } catch {
          throw new BadRequestException('layout_config không đúng định dạng JSON');
        }
      }
      this.validateLayoutConfig(parsed);
      updateData.layout_config = parsed;
      if (parsed.canvas_width) updateData.width = parsed.canvas_width;
      if (parsed.canvas_height) updateData.height = parsed.canvas_height;
    }

    if (file) {
      const filenameParts = file.originalname.split('.');
      const ext = filenameParts.length > 1 ? filenameParts.pop()! : 'png';
      const imageUrl = await this.storageService.uploadFile('frames', file.buffer, ext);
      updateData.image_url = imageUrl;
      updateData.thumbnail_url = imageUrl;
    }

    const updated = await this.framesService.update(id, updateData);

    if (dto.is_active !== undefined && existing.is_active !== dto.is_active) {
      if (dto.is_active) {
        this.eventEmitter.emit('frame.activated', { frame: updated, actorId: user?.id });
      } else {
        this.eventEmitter.emit('frame.deactivated', { frame: updated, actorId: user?.id });
      }
    }

    return updated;
  }

  @Post(':id/duplicate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Nhân bản một frame tạo bản sao mới' })
  async duplicate(@Param('id') id: string, @CurrentUser() user: { id: string }) {
    return this.framesService.duplicate(id, user.id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Xóa frame (kèm xóa file trên R2)' })
  async remove(@Param('id') id: string) {
    const frame = await this.framesService.findOne(id);
    if (frame.image_url) {
      try {
        await this.storageService.deleteFile(frame.image_url);
      } catch (err) {
        // Ignored if file doesn't exist on remote
      }
    }
    await this.framesService.remove(id);
    return { message: 'Xóa frame thành công' };
  }

  private validateLayoutConfig(config: any) {
    if (!config || !config.canvas_width || !config.canvas_height || !Array.isArray(config.slots)) {
      throw new BadRequestException(
        'layout_config phải có canvas_width, canvas_height và mảng slots',
      );
    }
    for (const slot of config.slots) {
      if (
        typeof slot.x !== 'number' ||
        typeof slot.y !== 'number' ||
        typeof slot.width !== 'number' ||
        typeof slot.height !== 'number'
      ) {
        throw new BadRequestException(
          'Mỗi slot trong layout_config phải có x, y, width, height là số',
        );
      }
    }
  }
}
