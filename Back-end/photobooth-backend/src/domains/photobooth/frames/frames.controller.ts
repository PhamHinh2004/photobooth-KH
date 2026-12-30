import { Public } from '../../../core/decorators/public.decorator';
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
import sharp from 'sharp';
import { CurrentUser } from '../../../core/decorators/current-user.decorator';
import { Roles } from '../../../core/decorators/roles.decorator';
import { Role } from '../../../core/enums/role.enum';
import { OptionalJwtAuthGuard } from '../../../core/guards/optional-jwt-auth.guard';
import { StorageService } from '../../../infrastructure/storage/storage.service';
import { CreateFrameDto } from './dto/create-frame.dto';
import { GetFramesQueryDto } from './dto/get-frames-query.dto';
import { AdminGetFramesQueryDto } from './dto/admin-get-frames-query.dto';
import { UpdateFrameDto } from './dto/update-frame.dto';
import { SessionTypeSupported } from './entities/frame.entity';
import { FramesService } from './frames.service';
import { TypeStylesService } from '../type-styles/type-styles.service';
import {
  assertValidFrameUpload,
  assertSlots,
  LayoutConfig,
} from './frame-validator';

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

    let layoutConfig: LayoutConfig;
    if (typeof dto.layout_config === 'string') {
      try {
        layoutConfig = JSON.parse(dto.layout_config);
      } catch {
        throw new BadRequestException(
          'layout_config không đúng định dạng JSON',
        );
      }
    } else {
      layoutConfig = dto.layout_config as any;
    }

    // Kiểm tra tính hợp lệ bằng sharp: kích thước, slots, độ trong suốt ở tâm ô
    const meta = await assertValidFrameUpload(
      file.buffer,
      layoutConfig,
      dto.session_type_supported,
    );

    if (dto.type_style_id) {
      await this.typeStylesService.findOne(dto.type_style_id);
    }

    const filenameParts = file.originalname.split('.');
    const ext = filenameParts.length > 1 ? filenameParts.pop()! : 'png';
    const imageUrl = await this.storageService.uploadFile(
      'frames',
      file.buffer,
      ext,
    );

    // Tự động sinh thumbnail WebP 480px chất lượng cao để tải danh sách nhanh chóng
    let thumbnailUrl = imageUrl;
    try {
      const thumbBuffer = await sharp(file.buffer)
        .resize({ width: 480, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      thumbnailUrl = await this.storageService.uploadFile(
        'frames/thumbs',
        thumbBuffer,
        'webp',
      );
    } catch {
      thumbnailUrl = imageUrl;
    }

    const created = await this.framesService.create({
      name: dto.name,
      image_url: imageUrl,
      thumbnail_url: thumbnailUrl,
      width: meta.width || layoutConfig.canvas_width,
      height: meta.height || layoutConfig.canvas_height,
      aspect_ratio: dto.aspect_ratio,
      session_type_supported:
        dto.session_type_supported ?? SessionTypeSupported.BOTH,
      required_tier: dto.required_tier,
      sort_order: dto.sort_order ?? 0,
      layout_config: layoutConfig,
      type_style_id: dto.type_style_id ?? null,
      created_by: user.id,
      is_active: dto.is_active ?? false,
      is_booking_only: dto.is_booking_only ?? false,
    });

    if (created.is_active && !created.is_booking_only) {
      this.eventEmitter.emit('frame.released', {
        frame: created,
        actorId: user.id,
      });
    }

    return created;
  }

  @Get('admin/stats')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      'Thống kê tổng quan số liệu Frame cho Admin (tổng số, active, usage, avg rating)',
  })
  getFrameStatsForAdmin() {
    return this.framesService.getFrameStatsForAdmin();
  }

  @Get('admin')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      'Lấy danh sách frame cho trang Admin (phân trang, lọc theo style, session, aspect ratio, trạng thái)',
  })
  findFramesForAdmin(@Query() query: AdminGetFramesQueryDto) {
    return this.framesService.findFramesForAdmin(query);
  }

  @Public()
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary:
      'Danh sách frame public (kèm cờ can_use & is_locked theo hạng thành viên hiện tại)',
  })
  findAll(
    @Query() query: GetFramesQueryDto,
    @CurrentUser() user?: { id?: string } | null,
  ) {
    return this.framesService.findAll(query, user?.id);
  }

  @Public()
  @Get('aspect-ratio/:aspectRatio')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Danh sách frame theo aspect ratio (kèm cờ can_use & is_locked)',
  })
  findByAspectRatio(
    @Param('aspectRatio') aspectRatio: string,
    @Query('name') name?: string,
    @CurrentUser() user?: { id?: string } | null,
  ) {
    return this.framesService.findByAspectRatio(aspectRatio, name, user?.id);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết một frame theo id' })
  findOne(@Param('id') id: string) {
    return this.framesService.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      'Cập nhật frame (hỗ trợ cập nhật thông tin metadata hoặc upload ảnh thay thế)',
  })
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
    if (dto.aspect_ratio !== undefined)
      updateData.aspect_ratio = dto.aspect_ratio;
    if (dto.session_type_supported !== undefined)
      updateData.session_type_supported = dto.session_type_supported;
    if (dto.sort_order !== undefined) updateData.sort_order = dto.sort_order;
    if (dto.is_active !== undefined) updateData.is_active = dto.is_active;
    if (dto.is_booking_only !== undefined)
      updateData.is_booking_only = dto.is_booking_only;
    if (dto.required_tier !== undefined)
      updateData.required_tier = dto.required_tier;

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
          throw new BadRequestException(
            'layout_config không đúng định dạng JSON',
          );
        }
      }
      this.validateLayoutConfig(
        parsed,
        dto.session_type_supported || existing.session_type_supported,
      );
      updateData.layout_config = parsed;
      if (parsed.canvas_width) updateData.width = parsed.canvas_width;
      if (parsed.canvas_height) updateData.height = parsed.canvas_height;
    }

    if (file) {
      const layoutToCheck = updateData.layout_config || existing.layout_config;
      if (layoutToCheck) {
        await assertValidFrameUpload(
          file.buffer,
          layoutToCheck,
          updateData.session_type_supported || existing.session_type_supported,
        );
      }
      const filenameParts = file.originalname.split('.');
      const ext = filenameParts.length > 1 ? filenameParts.pop()! : 'png';
      const imageUrl = await this.storageService.uploadFile(
        'frames',
        file.buffer,
        ext,
      );
      updateData.image_url = imageUrl;

      try {
        const thumbBuffer = await sharp(file.buffer)
          .resize({ width: 480, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        updateData.thumbnail_url = await this.storageService.uploadFile(
          'frames/thumbs',
          thumbBuffer,
          'webp',
        );
      } catch {
        updateData.thumbnail_url = imageUrl;
      }
    }

    const updated = await this.framesService.update(id, updateData);

    if (dto.is_active !== undefined && existing.is_active !== dto.is_active) {
      if (dto.is_active && !updated.is_booking_only) {
        this.eventEmitter.emit('frame.activated', {
          frame: updated,
          actorId: user?.id,
        });
      }
    }

    return updated;
  }

  @Patch(':id/layout')
  @Roles(Role.ADMIN)
  @ApiOperation({
    summary:
      'Cập nhật vị trí slots (layout_config) của frame đã có mà không cần upload lại ảnh',
  })
  async updateLayout(
    @Param('id') id: string,
    @Body('layout_config') layoutConfigInput: any,
  ) {
    const frame = await this.framesService.findOne(id);
    let layoutConfig: LayoutConfig = layoutConfigInput;
    if (typeof layoutConfigInput === 'string') {
      try {
        layoutConfig = JSON.parse(layoutConfigInput);
      } catch {
        throw new BadRequestException(
          'layout_config không đúng định dạng JSON',
        );
      }
    }

    if (!layoutConfig) {
      throw new BadRequestException('Vui lòng cung cấp layout_config');
    }

    // Đảm bảo canvas_width & canvas_height đồng bộ với frame nếu thiếu
    if (!layoutConfig.canvas_width && frame.width) {
      layoutConfig.canvas_width = frame.width;
    }
    if (!layoutConfig.canvas_height && frame.height) {
      layoutConfig.canvas_height = frame.height;
    }

    assertSlots(layoutConfig, frame.session_type_supported);

    // Thử tải ảnh từ R2 về và kiểm tra tâm ô có trong suốt không
    if (frame.image_url) {
      try {
        const buffer = await this.storageService.getFileBuffer(frame.image_url);
        await assertValidFrameUpload(
          buffer,
          layoutConfig,
          frame.session_type_supported,
        );
      } catch (err: any) {
        if (err instanceof BadRequestException) {
          throw err;
        }
        // Bỏ qua lỗi kết nối R2 nếu không fetch được nhưng assertSlots đã đảm bảo cấu trúc
      }
    }

    return this.framesService.update(id, {
      layout_config: layoutConfig,
      width: layoutConfig.canvas_width || frame.width,
      height: layoutConfig.canvas_height || frame.height,
    });
  }

  @Post(':id/duplicate')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Nhân bản một frame tạo bản sao mới' })
  async duplicate(
    @Param('id') id: string,
    @CurrentUser() user: { id: string },
  ) {
    return this.framesService.duplicate(id, user.id);
  }

  @Delete(':id')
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

  private validateLayoutConfig(config: any, sessionType?: string) {
    if (
      !config ||
      !config.canvas_width ||
      !config.canvas_height ||
      !Array.isArray(config.slots)
    ) {
      throw new BadRequestException(
        'layout_config phải có canvas_width, canvas_height và mảng slots',
      );
    }
    assertSlots(config, sessionType);
  }
}
