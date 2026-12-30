import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { Frame } from './entities/frame.entity';
import { GetFramesQueryDto } from './dto/get-frames-query.dto';
import { AdminGetFramesQueryDto } from './dto/admin-get-frames-query.dto';
import { SubscriptionsService } from '../../commerce/subscriptions/subscriptions.service';
import { canAccessTier, SubscriptionTier } from '../../../core/enums/subscription-tier.enum';

@Injectable()
export class FramesService {
  constructor(
    @InjectRepository(Frame)
    private readonly frameRepository: Repository<Frame>,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  async create(
    data: Omit<
      Frame,
      'id' | 'is_active' | 'is_booking_only' | 'usage_count' | 'created_at' | 'updated_at' | 'created_by' | 'rating' | 'rating_count' | 'type_style' | 'required_tier'
    > & { created_by: string; is_active?: boolean; is_booking_only?: boolean; required_tier?: SubscriptionTier },
  ) {
    const { created_by, ...rest } = data;
    const frame = this.frameRepository.create({
      ...rest,
      created_by: { id: created_by } as any,
    });
    return this.frameRepository.save(frame);
  }

  /**
   * Danh sách frame public cho khách hàng chọn khi chụp ảnh (kèm cờ can_use & is_locked theo hạng thành viên hiện tại)
   */
  async findAll(query: GetFramesQueryDto, accountId?: string | null) {
    const qb = this.frameRepository
      .createQueryBuilder('frame')
      .leftJoinAndSelect('frame.type_style', 'type_style')
      .where('frame.is_active = :isActive', { isActive: true })
      .andWhere('frame.is_booking_only = :isBookingOnly', { isBookingOnly: false });

    if (query.typeStyleId) {
      qb.andWhere('frame.type_style_id = :typeStyleId', { typeStyleId: query.typeStyleId });
    }

    if (query.name) {
      qb.andWhere('frame.name ILIKE :name', { name: `%${query.name}%` });
    }
    if (query.sessionType) {
      qb.andWhere('frame.session_type_supported = :sessionType', { sessionType: query.sessionType });
    }
    if (query.tier) {
      qb.andWhere('frame.required_tier = :tier', { tier: query.tier });
    }
    if (query.minRating) {
      qb.andWhere('frame.rating >= :minRating', { minRating: query.minRating });
    }

    const sortBy = query.sortBy || 'sort_order';
    const sortOrder = (query.sortOrder || 'asc').toUpperCase() as 'ASC' | 'DESC';
    qb.orderBy(`frame.${sortBy}`, sortOrder);

    const [frames, userTier] = await Promise.all([
      qb.getMany(),
      this.subscriptionsService.getEffectiveTier(accountId),
    ]);

    return frames.map((f) => this.attachTierAccessFlags(f, userTier));
  }

  /**
   * Danh sách frame phục vụ trang quản trị Admin: hỗ trợ tìm kiếm, đa bộ lọc, phân trang, lấy cả active và inactive
   */
  async findFramesForAdmin(query: AdminGetFramesQueryDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const limit = query.limit && query.limit > 0 ? query.limit : 12;
    const skip = (page - 1) * limit;

    const qb = this.frameRepository
      .createQueryBuilder('frame')
      .leftJoinAndSelect('frame.type_style', 'type_style')
      .leftJoinAndSelect('frame.created_by', 'created_by');

    if (query.search?.trim()) {
      qb.andWhere('frame.name ILIKE :search', { search: `%${query.search.trim()}%` });
    }

    if (query.typeStyleId) {
      if (query.typeStyleId === 'unassigned') {
        qb.andWhere('frame.type_style_id IS NULL');
      } else {
        qb.andWhere('frame.type_style_id = :typeStyleId', { typeStyleId: query.typeStyleId });
      }
    }

    if (query.sessionType) {
      qb.andWhere('frame.session_type_supported = :sessionType', { sessionType: query.sessionType });
    }

    if (query.aspectRatio) {
      qb.andWhere('frame.aspect_ratio = :aspectRatio', { aspectRatio: query.aspectRatio });
    }

    if (typeof query.isActive === 'boolean') {
      qb.andWhere('frame.is_active = :isActive', { isActive: query.isActive });
    }

    if (typeof query.isBookingOnly === 'boolean') {
      qb.andWhere('frame.is_booking_only = :isBookingOnly', { isBookingOnly: query.isBookingOnly });
    }

    if (query.requiredTier) {
      qb.andWhere('frame.required_tier = :requiredTier', { requiredTier: query.requiredTier });
    }

    const sortBy = query.sortBy || 'sort_order';
    const sortOrder = (query.sortOrder || 'ASC').toUpperCase() as 'ASC' | 'DESC';
    qb.orderBy(`frame.${sortBy}`, sortOrder);
    if (sortBy !== 'created_at') {
      qb.addOrderBy('frame.created_at', 'DESC');
    }

    qb.skip(skip).take(limit);

    const [items, total] = await qb.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  /**
   * Thống kê tổng quan số liệu Frame cho trang Admin Dashboard & Quản lý Frame
   */
  async getFrameStatsForAdmin() {
    const totalFrames = await this.frameRepository.count();
    const activeFrames = await this.frameRepository.count({ where: { is_active: true } });
    const inactiveFrames = totalFrames - activeFrames;

    const usageResult = await this.frameRepository
      .createQueryBuilder('frame')
      .select('SUM(frame.usage_count)', 'totalUsage')
      .addSelect('AVG(frame.rating)', 'avgRating')
      .getRawOne();

    const topFrames = await this.frameRepository.find({
      relations: { type_style: true },
      order: { usage_count: 'DESC', rating: 'DESC' },
      take: 4,
    });

    return {
      totalFrames,
      activeFrames,
      inactiveFrames,
      totalUsage: Number(usageResult?.totalUsage || 0),
      avgRating: Number(Number(usageResult?.avgRating || 0).toFixed(1)),
      topFrames,
    };
  }

  async findByAspectRatio(aspectRatio: string, name?: string, accountId?: string | null) {
    const where: any = { is_active: true, is_booking_only: false, aspect_ratio: aspectRatio as any };
    if (name) {
      where.name = ILike(`%${name}%`);
    }
    const [frames, userTier] = await Promise.all([
      this.frameRepository.find({
        where,
        relations: { type_style: true },
        order: { sort_order: 'ASC' },
      }),
      this.subscriptionsService.getEffectiveTier(accountId),
    ]);
    return frames.map((f) => this.attachTierAccessFlags(f, userTier));
  }

  private attachTierAccessFlags(frame: Frame, userTier: SubscriptionTier) {
    const requiredTier = frame.required_tier || SubscriptionTier.FREE;
    const canUse = canAccessTier(userTier, requiredTier);
    return {
      ...frame,
      required_tier: requiredTier,
      can_use: canUse,
      is_locked: !canUse,
    };
  }

  async findOne(id: string) {
    const frame = await this.frameRepository.findOne({
      where: { id },
      relations: { type_style: true, created_by: true },
    });
    if (!frame) throw new NotFoundException('Không tìm thấy frame');
    return frame;
  }

  async update(id: string, updateData: Partial<Frame>) {
    const frame = await this.findOne(id);
    Object.assign(frame, updateData);
    return this.frameRepository.save(frame);
  }

  async duplicate(id: string, userId: string) {
    const original = await this.findOne(id);
    const clone = this.frameRepository.create({
      name: `${original.name} (Bản sao)`,
      image_url: original.image_url,
      thumbnail_url: original.thumbnail_url,
      width: original.width,
      height: original.height,
      aspect_ratio: original.aspect_ratio,
      session_type_supported: original.session_type_supported,
      sort_order: (original.sort_order || 0) + 1,
      layout_config: original.layout_config,
      type_style_id: original.type_style_id,
      created_by: { id: userId } as any,
      is_active: false,
      is_booking_only: original.is_booking_only,
      usage_count: 0,
      rating: 0,
      rating_count: 0,
    });
    return this.frameRepository.save(clone);
  }

  remove(id: string) {
    return this.frameRepository.delete(id);
  }

  /**
   * Tăng số lượt chụp (usage_count) của frame lên 1 sau mỗi lần khách chụp hoàn tất
   */
  async incrementUsageCount(frameId: string) {
    if (!frameId) return;
    try {
      await this.frameRepository.increment({ id: frameId }, 'usage_count', 1);
    } catch {
      // Bỏ qua nếu frame không tồn tại
    }
  }
}
