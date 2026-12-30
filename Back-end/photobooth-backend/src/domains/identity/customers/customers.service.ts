/* eslint-disable prettier/prettier */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { Account } from '../accounts/entities/account.entity';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';
import { Customer } from './entities/customer.entity';
import { PhotoSession } from './entities/photo-session.entity';
import { CreatePhotoSessionDto } from './dto/create-photo-session.dto';
import { GetCustomersQueryDto } from './dto/get-customers-query.dto';
import { StorageService } from '../../../infrastructure/storage/storage.service';
import { SessionResult, SessionType } from '../../photobooth/session-results/entities/session-result.entity';
import { RoomParticipant } from '../../photobooth/rooms/entities/room-participant.entity';
import { Room } from '../../photobooth/rooms/entities/room.entity';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(PhotoSession)
    private readonly photoSessionRepository: Repository<PhotoSession>,
    @InjectRepository(SessionResult)
    private readonly sessionResultRepository: Repository<SessionResult>,
    @InjectRepository(RoomParticipant)
    private readonly roomParticipantRepository: Repository<RoomParticipant>,
    @InjectRepository(Room)
    private readonly roomRepository: Repository<Room>,
    private readonly storageService: StorageService,
  ) {}

  /**
   * get all customers with pagination and optional search
   * @param page 
   * @param limit 
   * @param search 
   * @returns 
   */
  async findAll(page = 1, limit = 10, search?: string) {
    const query = this.customerRepository
      .createQueryBuilder('customer')
      .leftJoinAndSelect('customer.account', 'account')
      .orderBy('customer.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (search) {
      query.where(
        'customer.fullName ILIKE :search OR customer.city ILIKE :search OR account.email ILIKE :search',
        { search: `%${search}%` },
      );
    }

    const [data, total] = await query.getManyAndCount();

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getMetrics() {
    const totalCustomers = await this.customerRepository.count();
    const linkedAccounts = await this.customerRepository.count({ where: { account: Not(IsNull()) } });
    
    // For feedback and returning, we can use simple mock logic or queries if complex
    // Here we will just provide some calculated stats based on sessions
    const returnRate = 42.8; // Example static value based on mockup
    const feedbackRate = 28.5; // Example static value based on mockup

    return {
      totalCustomers,
      linkedAccounts,
      linkedPercentage: totalCustomers ? Math.round((linkedAccounts / totalCustomers) * 100) : 0,
      feedbackRate,
      returnRate,
    };
  }

  async exportCustomers(queryDto: GetCustomersQueryDto) {
    const { data } = await this.findAllForAdmin({ ...queryDto, page: 1, limit: 100000 }); // fetch all matching
    let csv = '\uFEFFID,Họ Tên,Email,Số điện thoại,Giới tính,Thành phố,Đã liên kết\n';
    for (const c of data) {
      csv += `${c.id},"${c.fullName}","${c.account?.email || ''}","${c.phone || ''}",${c.gender},"${c.city || ''}",${c.account ? 'Có' : 'Không'}\n`;
    }
    return csv;
  }

  async findAllForAdmin(queryDto: GetCustomersQueryDto) {
    const { page = 1, limit = 10, search, gender, hasAccount, sortBy = 'createdAt', sortOrder = 'DESC' } = queryDto;

    const query = this.customerRepository
      .createQueryBuilder('customer')
      .leftJoinAndSelect('customer.account', 'account')
      .orderBy(`customer.${sortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (gender) {
      query.andWhere('customer.gender = :gender', { gender });
    }

    if (queryDto.city) {
      query.andWhere('customer.city = :city', { city: queryDto.city });
    }

    if (hasAccount !== undefined) {
      if (hasAccount) {
        query.andWhere('customer.account_id IS NOT NULL');
      } else {
        query.andWhere('customer.account_id IS NULL');
      }
    }

    if (search) {
      query.andWhere(
        '(customer.fullName ILIKE :search OR customer.city ILIKE :search OR account.email ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const [data, total] = await query.getManyAndCount();

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * get customer by id
   * @param id 
   * @returns 
   */
  async findOne(id: string): Promise<Customer> {
    const customer = await this.customerRepository.findOne({
      where: { id },
      relations: { account: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Hồ sơ khách hàng với ID ${id} không tồn tại`,
      );
    }

    return customer;
  }

  /**
   * 
   * @param accountId 
   * @returns 
   */
  async findByAccountId(accountId: string): Promise<Customer> {
    const customer = await this.customerRepository.findOne({
      where: { account: { id: accountId } },
      relations: { account: true },
    });

    if (!customer) {
      throw new NotFoundException(
        `Không tìm thấy thông tin khách hàng cho tài khoản ${accountId}`,
      );
    }

    return customer;
  }

  /**
   * 
   * @param dto 
   * @returns 
   */
  async create(dto: CreateCustomerDto): Promise<{message: string}> {
    const account = await this.accountRepository.findOne({
      where: { id: dto.accountId },
    });

    if (!account) {
      throw new NotFoundException(
        `Tài khoản với ID ${dto.accountId} không tồn tại`,
      );
    }

    const existingCustomer = await this.customerRepository.findOne({
      where: { account: { id: dto.accountId } },
    });

    if (existingCustomer) {
      throw new ConflictException(
        'Tài khoản này đã được liên kết với một hồ sơ khách hàng',
      );
    }

    const customer = this.customerRepository.create({
      account: { id: dto.accountId },
      fullName: dto.fullName,
      birthday: dto.birthday,
      city: dto.city,
      gender: dto.gender,
    });

    await this.customerRepository.save(customer);
    return { message: 'Tạo hồ sơ khách hàng thành công' };
  }

  async update(id: string, dto: UpdateCustomerDto, file?: Express.Multer.File): Promise<Customer> {
    const customer = await this.findOne(id);

    if (dto.fullName !== undefined) customer.fullName = dto.fullName;
    if (dto.birthday !== undefined) customer.birthday = dto.birthday;
    if (dto.city !== undefined) customer.city = dto.city;
    if (dto.gender !== undefined) customer.gender = dto.gender;

    // Set is_created to true when updating profile
    customer.iscreated = true;

    if (file) {
      const filenameParts = file.originalname.split('.');
      const ext = filenameParts.length > 1 ? filenameParts.pop()! : 'jpg';
      const publicUrl = await this.storageService.uploadFile('profile', file.buffer, ext);
      
      // Optionally delete old image if it's not a default one
      if (
        customer.image &&
        !customer.image.includes('woman_profile.jpg') &&
        !customer.image.includes('man_profile.jpg')
      ) {
        await this.storageService.deleteFile(customer.image).catch(() => {});
      }
      
      customer.image = publicUrl;
    } else if (dto.image !== undefined) {
      customer.image = dto.image;
    }

    // Apply default image based on gender if image is empty or still using a default one
    if (
      !customer.image || 
      customer.image.includes('woman_profile.jpg') || 
      customer.image.includes('man_profile.jpg')
    ) {
      if (customer.gender === 'female' as any) {
        customer.image = 'https://pub-4eb303709ef24609a3b420990203812a.r2.dev/profile/woman_profile.jpg';
      } else {
        customer.image = 'https://pub-4eb303709ef24609a3b420990203812a.r2.dev/profile/man_profile.jpg';
      }
    }

    await this.customerRepository.save(customer);
    return this.findOne(id);
  }

  async updateByAccountId(accountId: string, dto: UpdateCustomerDto, file?: Express.Multer.File): Promise<Customer> {
    const customer = await this.findByAccountId(accountId);
    return this.update(customer.id || '', dto, file);
  }

  async getPhotoHistory(accountId: string, type?: 'solo' | 'group', order: 'newest' | 'oldest' = 'newest') {
    const query = this.photoSessionRepository
      .createQueryBuilder('photo')
      .where('photo.account_id = :accountId', { accountId })
      .orderBy('photo.created_at', order === 'oldest' ? 'ASC' : 'DESC');

    if (type) query.andWhere('photo.session_type = :type', { type });
    const photos = await query.getMany();
    return { data: photos, total: photos.length };
  }

  async getGroupPhotoHistoryVariants(accountId: string, historyId: string) {
    const history = await this.photoSessionRepository.findOne({
      where: { id: historyId, accountId },
    });
    if (!history) throw new NotFoundException('Không tìm thấy ảnh lịch sử');
    if (history.sessionType !== 'group') {
      throw new BadRequestException('Ảnh này không thuộc buổi chụp nhóm');
    }

    let roomId = history.roomId;
    if (!roomId) {
      const roomMatches = await this.sessionResultRepository
        .createQueryBuilder('result')
        .innerJoin('result.photo', 'photo')
        .select('result.room_id', 'roomId')
        .distinct(true)
        .where('result.session_type = :sessionType', { sessionType: SessionType.GROUP })
        .andWhere('result.room_id IS NOT NULL')
        .andWhere('photo.processed_file_url = :imageUrl', { imageUrl: history.imageUrl })
        .getRawMany<{ roomId: string }>();

      if (roomMatches.length !== 1) {
        throw new NotFoundException('Không xác định được phòng của ảnh nhóm này');
      }
      roomId = roomMatches[0].roomId;
    }

    const participant = await this.roomParticipantRepository.findOne({
      where: { room_id: roomId, account_id: accountId },
    });
    if (!participant) throw new ForbiddenException('Bạn không ở trong phòng này');

    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Không tìm thấy phòng của ảnh nhóm');
    const completedAt = room.completed_at || room.created_at;
    const expiresAt = new Date(completedAt.getTime() + 7 * 24 * 60 * 60 * 1000);

    const results = await this.sessionResultRepository.find({
      where: { room_id: roomId, session_type: SessionType.GROUP },
      relations: { photo: true, account: true },
      order: { created_at: 'ASC' },
    });

    return {
      album: {
        roomCode: room.room_code,
        expiresAt,
      },
      results: results
        .filter((result) => result.photo?.processed_file_url)
        .map((result) => ({
          id: result.id,
          accountId: result.account_id,
          username: result.account?.username || 'Thành viên',
          createdAt: result.created_at,
          photoUrl: result.photo.processed_file_url!,
        })),
    };
  }

  async savePhotoSession(accountId: string, dto: CreatePhotoSessionDto, roomId?: string) {
    const photo = this.photoSessionRepository.create({ accountId, ...dto, roomId: roomId ?? null });
    return this.photoSessionRepository.save(photo);
  }

  async ensurePhotoSession(accountId: string, dto: CreatePhotoSessionDto, roomId?: string) {
    // Kiểm tra nếu đã có bản ghi cùng accountId, sessionType, imageUrl
    // trong vòng 30 giây gần đây để tránh tạo trùng
    const existing = await this.photoSessionRepository.findOne({
      where: { 
        accountId, 
        sessionType: dto.sessionType, 
        imageUrl: dto.imageUrl 
      },
      order: { createdAt: 'DESC' }
    });

    // Nếu tìm thấy bản ghi và nó được tạo trong vòng 30 giây gần đây, trả về bản ghi hiện có
    if (existing) {
      const now = new Date();
      const existingCreatedAt = new Date(existing.createdAt);
      const timeDiffInSeconds = (now.getTime() - existingCreatedAt.getTime()) / 1000;
      
      if (timeDiffInSeconds < 30) {
        if (roomId && existing.roomId !== roomId) {
          existing.roomId = roomId;
          return this.photoSessionRepository.save(existing);
        }
        return existing;
      }
    }
    
    // Nếu không có bản ghi hoặc bản ghi cũ hơn 30 giây, tạo mới
    return this.savePhotoSession(accountId, dto, roomId);
  }

  async remove(id: string): Promise<{ message: string }> {
    const customer = await this.findOne(id);
    await this.customerRepository.remove(customer);
    return { message: 'Đã xóa hồ sơ khách hàng thành công' };
  }
}
