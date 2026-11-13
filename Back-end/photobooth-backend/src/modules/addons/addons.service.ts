import { Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Addon, AddonCategory } from './entities/addon.entity';
import { CreateAddonDto } from './dto/create-addon.dto';
import { UpdateAddonDto } from './dto/update-addon.dto';
import { QueryAddonDto } from './dto/query-addon.dto';

const DEFAULT_ADDONS: Partial<Addon>[] = [
  {
    name: 'Thiết kế Frame in độc quyền theo nhận diện',
    description: 'Designer vẽ riêng 3 mẫu demo duyệt trước tiệc 5 ngày, chỉnh sửa thoải mái',
    price: 500000,
    category: AddonCategory.DESIGN,
    tag: 'Phổ biến nhất',
    is_free: false,
    is_active: true,
    sort_order: 1,
  },
  {
    name: 'Nâng cấp Kiosk màn hình 4K 43-inch cảm ứng',
    description: 'Bốt chụp dáng đứng vỏ kim loại cao cấp, màn hình 4K siêu lớn, viền LED RGB sang trọng',
    price: 1200000,
    category: AddonCategory.EQUIPMENT,
    tag: 'Sang trọng',
    is_free: false,
    is_active: true,
    sort_order: 2,
  },
  {
    name: 'AI Filter độc quyền thương hiệu / Tone tiệc',
    description: 'Bộ lọc AI thông minh làm mịn sáng da studio, filter biến hóa phong cách anime/cyberpunk',
    price: 800000,
    category: AddonCategory.DIGITAL,
    tag: 'Độc quyền AI',
    is_free: false,
    is_active: true,
    sort_order: 3,
  },
  {
    name: 'Backdrop kim tuyến lấp lánh Y2K Metallic Hologram',
    description: 'Kích thước 2.4m x 2.4m, hiệu ứng bắt sáng sân khấu cực kỳ bắt mắt dưới ánh đèn tiệc',
    price: 800000,
    category: AddonCategory.EQUIPMENT,
    tag: null,
    is_free: false,
    is_active: true,
    sort_order: 4,
  },
  {
    name: 'Cuốn Album lưu niệm ký tên cho khách mời',
    description: 'Bìa da hoặc vải lụa ép kim, kèm bộ bút nhũ màu và keo dán ảnh lấy ngay vào sổ ký tên',
    price: 600000,
    category: AddonCategory.PREMIUM,
    tag: null,
    is_free: false,
    is_active: true,
    sort_order: 5,
  },
  {
    name: 'Màn hình phụ Live Slideshow chiếu trực tiếp sân khấu',
    description: 'Đồng bộ ảnh vừa chụp hiển thị ngay lên màn hình LED chính của sự kiện qua HDMI/Cloud',
    price: 1200000,
    category: AddonCategory.EQUIPMENT,
    tag: null,
    is_free: false,
    is_active: true,
    sort_order: 6,
  },
  {
    name: 'Bộ phụ kiện Props chụp hình độc quyền Y2K',
    description: 'Kính râm pixel Y2K, băng đô tai thỏ, bảng cầm tay hashtag dí dỏm',
    price: 0,
    category: AddonCategory.PROPS,
    tag: 'Miễn phí',
    is_free: true,
    is_active: true,
    sort_order: 7,
  },
];

@Injectable()
export class AddonsService implements OnModuleInit {
  private readonly logger = new Logger(AddonsService.name);

  constructor(
    @InjectRepository(Addon)
    private readonly addonRepo: Repository<Addon>,
  ) {}

  async onModuleInit() {
    try {
      const count = await this.addonRepo.count();
      if (count === 0) {
        const entities = DEFAULT_ADDONS.map((item) => this.addonRepo.create(item));
        await this.addonRepo.save(entities);
        this.logger.log(`Đã seed ${entities.length} dịch vụ Add-ons mặc định vào database.`);
      }
    } catch (error) {
      this.logger.warn(`Không thể auto-seed add-ons khi khởi động: ${(error as Error).message}`);
    }
  }

  async findPublicActive(): Promise<Addon[]> {
    return this.addonRepo.find({
      where: { is_active: true },
      order: { sort_order: 'ASC', created_at: 'ASC' },
    });
  }

  async findAllAdmin(query: QueryAddonDto): Promise<Addon[]> {
    const qb = this.addonRepo.createQueryBuilder('a');

    if (query.category && query.category !== 'all') {
      qb.andWhere('a.category = :category', { category: query.category });
    }

    if (query.is_active === 'true' || query.is_active === 'false') {
      qb.andWhere('a.is_active = :isActive', { isActive: query.is_active === 'true' });
    }

    if (query.search) {
      qb.andWhere('(a.name ILIKE :search OR a.description ILIKE :search OR a.tag ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    return qb.orderBy('a.sort_order', 'ASC').addOrderBy('a.created_at', 'ASC').getMany();
  }

  async findOne(id: string): Promise<Addon> {
    const addon = await this.addonRepo.findOne({ where: { id } });
    if (!addon) {
      throw new NotFoundException('Không tìm thấy dịch vụ Add-on');
    }
    return addon;
  }

  async create(dto: CreateAddonDto): Promise<Addon> {
    const isFree = Boolean(dto.is_free) || Number(dto.price ?? 0) === 0;
    const entity = this.addonRepo.create({
      ...dto,
      price: isFree ? 0 : Number(dto.price ?? 0),
      is_free: isFree,
      tag: dto.tag?.trim() || null,
      icon_url: dto.icon_url?.trim() || null,
    });
    return this.addonRepo.save(entity);
  }

  async update(id: string, dto: UpdateAddonDto): Promise<Addon> {
    const addon = await this.findOne(id);
    const nextIsFree = dto.is_free !== undefined ? dto.is_free : addon.is_free;
    const nextPrice = nextIsFree ? 0 : dto.price !== undefined ? Number(dto.price) : addon.price;

    Object.assign(addon, {
      ...dto,
      is_free: nextIsFree,
      price: nextPrice,
      tag: dto.tag !== undefined ? dto.tag?.trim() || null : addon.tag,
      icon_url: dto.icon_url !== undefined ? dto.icon_url?.trim() || null : addon.icon_url,
    });

    return this.addonRepo.save(addon);
  }

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const addon = await this.findOne(id);
    await this.addonRepo.remove(addon);
    return { deleted: true, id };
  }
}
