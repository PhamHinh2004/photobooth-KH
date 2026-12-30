import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Notification, NotificationType } from './entities/notification.entity';
import { CreateNotificationDto } from './dto/create-notification.dto';
import { BroadcastNotificationDto } from './dto/broadcast-notification.dto';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Role } from '../../../core/enums/role.enum';

@Injectable()
export class NotificationsService implements OnModuleInit {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    // Dọn dẹp các thông báo frame đã gửi nhầm cho tài khoản Admin trước đó
    try {
      const adminAccounts = await this.accountRepository.find({
        where: { role: Role.ADMIN },
        select: { id: true },
      });
      if (adminAccounts.length > 0) {
        const adminIds = adminAccounts.map((a) => a.id);
        await this.notificationRepository
          .createQueryBuilder()
          .delete()
          .where('recipient_account_id IN (:...adminIds)', { adminIds })
          .andWhere('type IN (:...frameTypes)', {
            frameTypes: [
              NotificationType.FRAME_RELEASED,
              NotificationType.FRAME_ACTIVATED,
              NotificationType.FRAME_DEACTIVATED,
            ],
          })
          .execute();
      }
    } catch {
      // Bỏ qua nếu có lỗi trong giai đoạn khởi tạo ban đầu
    }
  }

  async create(data: CreateNotificationDto): Promise<Notification> {
    const notification = this.notificationRepository.create({
      ...data,
      is_read: false,
    });
    const saved = await this.notificationRepository.save(notification);

    const notificationWithRelations = await this.notificationRepository.findOne({
      where: { id: saved.id },
      relations: {
        recipient: true,
        actor: { customer: true },
      },
    });

    this.eventEmitter.emit('notification.created', notificationWithRelations);
    return notificationWithRelations!;
  }

  async findByRecipient(recipientAccountId: string, page = 1, limit = 20) {
    const [data, total] = await this.notificationRepository.findAndCount({
      where: { recipient_account_id: recipientAccountId },
      order: { created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
      relations: {
        actor: { customer: true },
      },
    });

    const unreadCount = await this.notificationRepository.count({
      where: { recipient_account_id: recipientAccountId, is_read: false },
    });

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      unreadCount,
    };
  }

  async countUnread(recipientAccountId: string): Promise<{ count: number }> {
    const count = await this.notificationRepository.count({
      where: { recipient_account_id: recipientAccountId, is_read: false },
    });
    return { count };
  }

  async markAsRead(id: string, recipientAccountId: string): Promise<Notification> {
    const notification = await this.notificationRepository.findOne({
      where: { id, recipient_account_id: recipientAccountId },
      relations: {
        actor: { customer: true },
      },
    });
    if (!notification) {
      throw new NotFoundException('Thông báo không tồn tại');
    }

    if (!notification.is_read) {
      notification.is_read = true;
      notification.read_at = new Date();
      await this.notificationRepository.save(notification);
      this.eventEmitter.emit('notification.read', { accountId: recipientAccountId, id });
    }

    return notification;
  }

  async markAllAsRead(recipientAccountId: string) {
    await this.notificationRepository.update(
      { recipient_account_id: recipientAccountId, is_read: false },
      { is_read: true, read_at: new Date() },
    );

    this.eventEmitter.emit('notification.read_all', { accountId: recipientAccountId });
    return { success: true, message: 'Đã đánh dấu tất cả thông báo là đã đọc' };
  }

  async remove(id: string, recipientAccountId: string) {
    const notification = await this.notificationRepository.findOne({
      where: { id, recipient_account_id: recipientAccountId },
    });
    if (!notification) {
      throw new NotFoundException('Thông báo không tồn tại');
    }

    await this.notificationRepository.remove(notification);
    return { success: true, message: 'Đã xóa thông báo' };
  }

  async broadcast(dto: BroadcastNotificationDto, adminAccountId?: string) {
    if (dto.recipientAccountId) {
      const created = await this.create({
        recipient_account_id: dto.recipientAccountId,
        actor_account_id: adminAccountId ?? null,
        type: NotificationType.SYSTEM_ANNOUNCEMENT,
        title: dto.title,
        message: dto.message,
        action_url: dto.action_url ?? null,
      });
      return { totalSent: 1, notification: created };
    }

    const query: any = { isActive: true };
    if (dto.targetRole) {
      query.role = dto.targetRole;
    }
    const accounts = await this.accountRepository.find({
      where: query,
      select: { id: true },
    });

    for (const acc of accounts) {
      if (acc.id) {
        await this.create({
          recipient_account_id: acc.id,
          actor_account_id: adminAccountId ?? null,
          type: NotificationType.SYSTEM_ANNOUNCEMENT,
          title: dto.title,
          message: dto.message,
          action_url: dto.action_url ?? null,
        });
      }
    }

    return { totalSent: accounts.length };
  }

  /**
   * Phát thông báo chung tới người dùng khách hàng (CUSTOMER) đang hoạt động (ví dụ: Frame mới phát hành, mở lại, tạm ẩn)
   * Tuyệt đối không gửi cho tài khoản ADMIN hoặc STAFF
   */
  async broadcastToAllUsers(data: {
    type: NotificationType;
    title: string;
    message: string;
    entity_type?: string;
    entity_id?: string;
    action_url?: string | null;
    actor_account_id?: string | null;
  }) {
    // Chỉ gửi cho khách hàng (CUSTOMER), loại trừ ADMIN và STAFF
    const accounts = await this.accountRepository.find({
      where: {
        isActive: true,
        role: Role.CUSTOMER,
      },
      select: { id: true, role: true },
    });

    for (const acc of accounts) {
      if (acc.id) {
        if (data.actor_account_id && acc.id === data.actor_account_id) {
          continue;
        }
        try {
          await this.create({
            recipient_account_id: acc.id,
            actor_account_id: null, // Thông báo từ hệ thống KH Photobooth
            type: data.type,
            title: data.title,
            message: data.message,
            entity_type: data.entity_type ?? 'frame',
            entity_id: data.entity_id ?? null,
            action_url: data.action_url ?? null,
          });
        } catch {
          // Bỏ qua lỗi từng người dùng để không làm gián đoạn gửi hàng loạt
        }
      }
    }

    return { totalSent: accounts.length };
  }
}
