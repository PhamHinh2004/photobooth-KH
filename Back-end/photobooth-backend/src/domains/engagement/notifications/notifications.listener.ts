import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { NotificationsService } from './notifications.service';
import { Notification, NotificationType } from './entities/notification.entity';
import { Post } from '../../social/posts/entities/post.entity';
import { Comment } from '../../social/comments/entities/comment.entity';
import { Room } from '../../photobooth/rooms/entities/room.entity';
import { RoomParticipant } from '../../photobooth/rooms/entities/room-participant.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Role } from '../../../core/enums/role.enum';
import { MailService } from '../../../infrastructure/mail/mail.service';

@Injectable()
export class NotificationListener {
  private readonly logger = new Logger(NotificationListener.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(Comment)
    private readonly commentRepository: Repository<Comment>,
    @InjectRepository(Room)
    private readonly roomRepository: Repository<Room>,
    @InjectRepository(RoomParticipant)
    private readonly roomParticipantRepository: Repository<RoomParticipant>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    private readonly mailService: MailService,
    private readonly configService: ConfigService,
  ) {}

  @OnEvent('comment.created')
  async onCommentCreated(comment: Comment) {
    try {
      if (!comment || !comment.post_id || !comment.account_id || (comment as any).type === 'like') return;

      const actorName = comment.account?.username || 'Một người dùng';

      // 1. Nếu là reply comment cha
      let parentCommentOwnerId: string | null = null;
      if (comment.parent_comment_id) {
        const parentComment = await this.commentRepository.findOne({
          where: { id: comment.parent_comment_id },
          relations: { account: true },
        });

        if (
          parentComment &&
          parentComment.account_id &&
          parentComment.account_id !== comment.account_id
        ) {
          parentCommentOwnerId = parentComment.account_id;
          await this.notificationsService.create({
            recipient_account_id: parentComment.account_id,
            actor_account_id: comment.account_id,
            type: NotificationType.COMMENT_REPLIED,
            title: 'Có câu trả lời mới',
            message: `${actorName} đã trả lời bình luận của bạn`,
            entity_type: 'comment',
            entity_id: comment.id,
            action_url: `/reviews/${comment.post_id}`,
          });
        }
      }

      // 2. Thông báo cho chủ Post (trừ khi chính chủ post tự comment hoặc đã nhận thông báo reply)
      const post = await this.postRepository.findOne({
        where: { id: comment.post_id },
      });

      if (post && post.account_id && post.account_id !== comment.account_id) {
        if (!parentCommentOwnerId || post.account_id !== parentCommentOwnerId) {
          await this.notificationsService.create({
            recipient_account_id: post.account_id,
            actor_account_id: comment.account_id,
            type: NotificationType.POST_COMMENTED,
            title: 'Có bình luận mới',
            message: `${actorName} đã bình luận về bài viết của bạn`,
            entity_type: 'post',
            entity_id: post.id,
            action_url: `/reviews/${post.id}`,
          });
        }
      }
    } catch (err: any) {
      this.logger.error(`Error in onCommentCreated: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('post.liked')
  async onPostLiked(payload: {
    postId: string;
    accountId: string;
    likesCount: number;
    isLiked?: boolean;
  }) {
    try {
      // Chỉ tạo thông báo khi like (bỏ qua unlike)
      if (payload.isLiked === false) return;
      if (!payload.postId || !payload.accountId) return;

      const post = await this.postRepository.findOne({
        where: { id: payload.postId },
        relations: { account: true },
      });

      if (!post || !post.account_id) return;
      // Không tự thông báo cho chính mình
      if (post.account_id === payload.accountId) return;

      // Chống spam: Kiểm tra xem đã có thông báo like chưa đọc gần đây
      const existingUnread = await this.notificationRepository.findOne({
        where: {
          recipient_account_id: post.account_id,
          actor_account_id: payload.accountId,
          type: NotificationType.POST_LIKED,
          entity_id: post.id,
          is_read: false,
        },
      });

      if (existingUnread) {
        return;
      }

      await this.notificationsService.create({
        recipient_account_id: post.account_id,
        actor_account_id: payload.accountId,
        type: NotificationType.POST_LIKED,
        title: 'Lượt thích mới',
        message: 'đã thích bài viết của bạn',
        entity_type: 'post',
        entity_id: post.id,
        action_url: `/reviews/${post.id}`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onPostLiked: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('comment.liked')
  async onCommentLiked(payload: {
    commentId: string;
    postId: string;
    accountId: string;
    likesCount: number;
    isLiked?: boolean;
  }) {
    try {
      if (payload.isLiked === false) return;
      if (!payload.commentId || !payload.accountId) return;

      const comment = await this.commentRepository.findOne({
        where: { id: payload.commentId },
      });

      if (!comment || !comment.account_id) return;
      if (comment.account_id === payload.accountId) return;

      const existingUnread = await this.notificationRepository.findOne({
        where: {
          recipient_account_id: comment.account_id,
          actor_account_id: payload.accountId,
          type: NotificationType.COMMENT_LIKED,
          entity_id: comment.id,
          is_read: false,
        },
      });

      if (existingUnread) {
        return;
      }

      const commentSnippet =
        comment.content && comment.content.length > 30
          ? `${comment.content.substring(0, 30)}...`
          : comment.content;

      await this.notificationsService.create({
        recipient_account_id: comment.account_id,
        actor_account_id: payload.accountId,
        type: NotificationType.COMMENT_LIKED,
        title: 'Lượt thích bình luận mới',
        message: commentSnippet
          ? `đã thích bình luận của bạn: "${commentSnippet}"`
          : 'đã thích bình luận của bạn',
        entity_type: 'comment',
        entity_id: comment.id,
        action_url: `/reviews/${comment.post_id}`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onCommentLiked: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('post.reposted')
  async onPostReposted(payload: {
    postId: string;
    repostCount: number;
    accountId: string;
  }) {
    try {
      if (!payload.postId || !payload.accountId) return;

      const post = await this.postRepository.findOne({
        where: { id: payload.postId },
      });

      if (!post || !post.account_id) return;
      if (post.account_id === payload.accountId) return;

      await this.notificationsService.create({
        recipient_account_id: post.account_id,
        actor_account_id: payload.accountId,
        type: NotificationType.POST_REPOSTED,
        title: 'Bài viết được đăng lại',
        message: 'đã đăng lại bài viết của bạn',
        entity_type: 'post',
        entity_id: post.id,
        action_url: `/reviews/${post.id}`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onPostReposted: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('room.participant_joined')
  async onRoomParticipantJoined(payload: {
    roomId: string;
    participant: RoomParticipant;
  }) {
    try {
      if (!payload?.roomId || !payload?.participant) return;

      const room = await this.roomRepository.findOne({
        where: { id: payload.roomId },
      });

      if (!room || !room.host_account_id) return;
      if (room.host_account_id === payload.participant.account_id) return;

      await this.notificationsService.create({
        recipient_account_id: room.host_account_id,
        actor_account_id: payload.participant.account_id,
        type: NotificationType.ROOM_PARTICIPANT_JOINED,
        title: 'Thành viên mới vào phòng',
        message: 'đã tham gia phòng chụp của bạn',
        entity_type: 'room',
        entity_id: room.id,
        action_url: null,
      });
    } catch (err: any) {
      this.logger.error(
        `Error in onRoomParticipantJoined: ${err?.message}`,
        err?.stack,
      );
    }
  }

  @OnEvent('room.countdown_started')
  async onRoomCountdownStarted(payload: {
    roomId: string;
    roundIndex?: number;
    countdownSeconds?: number;
  }) {
    try {
      if (!payload?.roomId) return;
      // Chỉ thông báo ở hiệp đầu tiên (roundIndex === 0) để không spam mỗi hiệp chụp
      if (payload.roundIndex !== undefined && payload.roundIndex > 0) return;

      const room = await this.roomRepository.findOne({
        where: { id: payload.roomId },
      });
      if (!room) return;

      const participants = await this.roomParticipantRepository.find({
        where: { room_id: payload.roomId },
      });

      for (const p of participants) {
        if (p.account_id === room.host_account_id) continue;

        await this.notificationsService.create({
          recipient_account_id: p.account_id,
          actor_account_id: room.host_account_id,
          type: NotificationType.ROOM_COUNTDOWN_STARTED,
          title: 'Phòng chụp bắt đầu đếm ngược',
          message: 'Host đã bắt đầu phiên chụp ảnh, hãy chuẩn bị tạo dáng!',
          entity_type: 'room',
          entity_id: room.id,
          action_url: null,
        });
      }
    } catch (err: any) {
      this.logger.error(
        `Error in onRoomCountdownStarted: ${err?.message}`,
        err?.stack,
      );
    }
  }

  @OnEvent('gift.ready')
  async onGiftReady(payload: {
    accountId: string;
    sessionId?: string;
    title?: string;
    message?: string;
  }) {
    try {
      if (!payload?.accountId) return;

      await this.notificationsService.create({
        recipient_account_id: payload.accountId,
        actor_account_id: null,
        type: NotificationType.GIFT_READY,
        title: payload.title || 'Quà tặng đã sẵn sàng!',
        message:
          payload.message ||
          'Quà tặng/voucher từ lượt chụp đã sẵn sàng để bạn nhận.',
        entity_type: 'gift',
        entity_id: payload.sessionId || null,
        action_url: payload.sessionId ? `/capture` : `/profile`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onGiftReady: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('post.trending')
  async onPostTrending(payload: {
    post: Post;
    rank?: number;
    score?: number;
  }) {
    try {
      if (!payload?.post?.account_id) return;

      const rankText = payload.rank ? `Hạng #${payload.rank < 10 ? '0' + payload.rank : payload.rank}` : 'Top';
      await this.notificationsService.create({
        recipient_account_id: payload.post.account_id,
        actor_account_id: null,
        type: NotificationType.POST_TRENDING,
        title: '🎉 Bài viết lọt TOP XU HƯỚNG TUẦN!',
        message: `Chúc mừng! Bài viết của bạn đã vinh dự đạt ${rankText} với ${payload.score ?? Math.round(payload.post.trending_score)} điểm tương tác. Bấm để xem báo cáo hiệu suất!`,
        entity_type: 'post',
        entity_id: payload.post.id,
        action_url: `/reviews/${payload.post.id}/analytics`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onPostTrending: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('post.view_milestone')
  async onPostViewMilestone(payload: {
    post: Post;
    milestone: number;
    viewsCount: number;
  }) {
    try {
      if (!payload?.post?.account_id) return;

      // Kiểm tra xem đã gửi thông báo milestone này chưa (tránh spam)
      const existing = await this.notificationRepository.findOne({
        where: {
          recipient_account_id: payload.post.account_id,
          type: NotificationType.POST_VIEW_MILESTONE,
          entity_id: payload.post.id,
        },
      });
      if (existing) return; // Đã gửi rồi, bỏ qua

      await this.notificationsService.create({
        recipient_account_id: payload.post.account_id,
        actor_account_id: null,
        type: NotificationType.POST_VIEW_MILESTONE,
        title: `🌟 Cột mốc ${payload.milestone} lượt xem!`,
        message: `Tuyệt vời! Bài viết của bạn đã chạm mốc ${payload.milestone} lượt xem. Cộng đồng đang yêu thích nội dung của bạn — tiếp tục toả sáng nhé! ✨`,
        entity_type: 'post',
        entity_id: payload.post.id,
        action_url: `/reviews/${payload.post.id}`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onPostViewMilestone: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('post.rank_decreased')
  async onPostRankDecreased(payload: {
    post: Post;
    previousRank: number | null;
    currentRank: number | null;
  }) {
    try {
      if (!payload?.post?.account_id) return;

      const prevRankText = payload.previousRank ? `#${payload.previousRank < 10 ? '0' + payload.previousRank : payload.previousRank}` : 'Top xu hướng';
      const isStillInTop = payload.currentRank && payload.currentRank <= 10;
      const newRankText = isStillInTop ? `#${payload.currentRank! < 10 ? '0' + payload.currentRank : payload.currentRank}` : 'khỏi Top 10';

      const title = isStillInTop ? '📉 Thứ hạng xu hướng bị giảm' : '📉 Bài viết rớt khỏi Top 10 xu hướng';
      const message = isStillInTop
        ? `Bài viết của bạn đã bị tụt từ ${prevRankText} xuống ${newRankText} do các bài viết khác vừa nhận thêm nhiều tương tác. Hãy tăng cường tương tác để lấy lại vị thế nhé!`
        : `Bài viết của bạn đã rớt khỏi Top 10 xu hướng (trước đó là ${prevRankText}). Hãy tương tác nhiều hơn để khôi phục vị trí nhé!`;

      await this.notificationsService.create({
        recipient_account_id: payload.post.account_id,
        actor_account_id: null,
        type: NotificationType.POST_RANK_DECREASED,
        title,
        message,
        entity_type: 'post',
        entity_id: payload.post.id,
        action_url: `/reviews/${payload.post.id}/analytics`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onPostRankDecreased: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('post.rank_increased')
  async onPostRankIncreased(payload: {
    post: Post;
    previousRank: number | null;
    currentRank: number;
    score?: number;
  }) {
    try {
      if (!payload?.post?.account_id) return;

      const prevRankText = payload.previousRank ? `#${payload.previousRank < 10 ? '0' + payload.previousRank : payload.previousRank}` : '';
      const newRankText = `#${payload.currentRank < 10 ? '0' + payload.currentRank : payload.currentRank}`;

      await this.notificationsService.create({
        recipient_account_id: payload.post.account_id,
        actor_account_id: null,
        type: NotificationType.POST_RANK_INCREASED,
        title: '🚀 Bài viết vừa thăng hạng xu hướng!',
        message: `Tuyệt vời! Bài viết của bạn đã bứt phá từ ${prevRankText} lên ${newRankText} trên Bảng xếp hạng xu hướng!`,
        entity_type: 'post',
        entity_id: payload.post.id,
        action_url: `/reviews/${payload.post.id}/analytics`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onPostRankIncreased: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('frame.released')
  async onFrameReleased(payload: { frame: any; actorId?: string }) {
    try {
      if (!payload?.frame?.id) return;
      const frameName = payload.frame.name || 'Mới';
      await this.notificationsService.broadcastToAllUsers({
        type: NotificationType.FRAME_RELEASED,
        title: `✨ Frame mới phát hành: ${frameName}`,
        message: `Khung ảnh mới "${frameName}" vừa chính thức ra mắt! Bấm vào đây để chọn chụp đơn ngay.`,
        entity_type: 'frame',
        entity_id: payload.frame.id,
        action_url: `/capture?frameId=${payload.frame.id}`,
        actor_account_id: null,
      });
    } catch (err: any) {
      this.logger.error(`Error in onFrameReleased: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('frame.activated')
  async onFrameActivated(payload: { frame: any; actorId?: string }) {
    try {
      if (!payload?.frame?.id) return;
      const frameName = payload.frame.name || '';
      await this.notificationsService.broadcastToAllUsers({
        type: NotificationType.FRAME_ACTIVATED,
        title: `🎉 Khung ảnh đã mở lại: ${frameName}`,
        message: `Khung ảnh "${frameName}" đã được mở lại! Bấm vào đây để chọn chụp đơn ngay.`,
        entity_type: 'frame',
        entity_id: payload.frame.id,
        action_url: `/capture?frameId=${payload.frame.id}`,
        actor_account_id: null,
      });
    } catch (err: any) {
      this.logger.error(`Error in onFrameActivated: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('frame.deactivated')
  async onFrameDeactivated(payload: { frame: any; actorId?: string }) {
    try {
      if (!payload?.frame?.id) return;
      const frameName = payload.frame.name || '';
      await this.notificationsService.broadcastToAllUsers({
        type: NotificationType.FRAME_DEACTIVATED,
        title: `ℹ️ Khung ảnh tạm ẩn: ${frameName}`,
        message: `Khung ảnh "${frameName}" hiện đang tạm thời được đóng để bảo trì.`,
        entity_type: 'frame',
        entity_id: payload.frame.id,
        action_url: null,
        actor_account_id: null,
      });
    } catch (err: any) {
      this.logger.error(`Error in onFrameDeactivated: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('chat.handoff_requested')
  async onChatHandoffRequested(session: any) {
    try {
      if (!session || !session.id) return;

      const admins = await this.accountRepository.find({
        where: {
          role: In([Role.ADMIN, Role.STAFF]),
          isActive: true,
        },
      });

      const categoryLabels: Record<string, string> = {
        booking: 'Đổi / Hủy lịch booking',
        payment: 'Sự cố thanh toán',
        refund: 'Yêu cầu hoàn tiền',
        complaint: 'Khiếu nại dịch vụ',
        other: 'Hỗ trợ khách hàng',
        explicit: 'Yêu cầu gặp Admin',
      };

      const categoryName = categoryLabels[session.handoffCategory] || 'Hỗ trợ khách hàng';

      for (const admin of admins) {
        if (!admin.id) continue;

        // Chống spam: Nếu admin này đã có thông báo chưa đọc cho cùng phiên chat thì bỏ qua
        const existingUnread = await this.notificationRepository.findOne({
          where: {
            recipient_account_id: admin.id,
            type: NotificationType.CHAT_HANDOFF_REQUESTED,
            entity_id: session.id,
            is_read: false,
          },
        });

        if (existingUnread) continue;

        await this.notificationsService.create({
          recipient_account_id: admin.id,
          actor_account_id: session.accountId,
          type: NotificationType.CHAT_HANDOFF_REQUESTED,
          title: `🎧 Có khách cần hỗ trợ (${categoryName})`,
          message: session.handoffReason || `Khách hàng đang chờ Admin tiếp nhận cuộc trò chuyện.`,
          entity_type: 'chat_session',
          entity_id: session.id,
          action_url: `/admin/chat?sessionId=${session.id}`,
        });
      }
    } catch (err: any) {
      this.logger.error(`Error in onChatHandoffRequested: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('chat.admin_replied')
  async onChatAdminReplied(payload: { session: any; message: any }) {
    try {
      if (!payload?.session?.accountId || !payload?.message?.content) return;

      const contentSnippet =
        payload.message.content.length > 60
          ? `${payload.message.content.substring(0, 60)}...`
          : payload.message.content;

      await this.notificationsService.create({
        recipient_account_id: payload.session.accountId,
        actor_account_id: payload.message.senderAccountId || null,
        type: NotificationType.CHAT_ADMIN_REPLIED,
        title: '💬 Admin đã phản hồi tin nhắn của bạn',
        message: contentSnippet,
        entity_type: 'chat_session',
        entity_id: payload.session.id,
        action_url: `/chat?sessionId=${payload.session.id}`,
      });
    } catch (err: any) {
      this.logger.error(`Error in onChatAdminReplied: ${err?.message}`, err?.stack);
    }
  }

  @OnEvent('room.all_media_ready')
  async onRoomAllMediaReady(payload: {
    roomId: string;
    roomCode: string;
    photoCount: number;
    hasVideo: boolean;
    hasGif: boolean;
    expiresAt: Date;
  }) {
    try {
      const hasDriveConfigured = Boolean(
        this.configService.get<string>('GOOGLE_DRIVE_REFRESH_TOKEN') ||
          this.configService.get<string>('GOOGLE_REFRESH_TOKEN'),
      );
      if (hasDriveConfigured) {
        // Khi bật Google Drive export, DriveExportsService sẽ gửi thông báo ALBUM_READY & email kèm link Google Drive
        return;
      }

      const { roomId, roomCode, photoCount, hasVideo, hasGif, expiresAt } = payload;
      if (!roomId) return;

      const room = await this.roomRepository.findOne({ where: { id: roomId } });
      if (!room) return;

      const participants = await this.roomParticipantRepository.find({
        where: { room_id: roomId },
        relations: { account: true },
      });

      const frontendUrl =
        this.configService.get<string>('app.frontendUrl') || 'http://localhost:5173';
      const albumUrl = `${frontendUrl.replace(/\/$/, '')}/group/${roomCode}/album`;

      const expireDateStr = new Date(expiresAt).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });

      for (const p of participants) {
        if (!p.account_id) continue;

        // 1. Tạo In-app Notification có cảnh báo 7 ngày
        try {
          await this.notificationsService.create({
            recipient_account_id: p.account_id,
            actor_account_id: room.host_account_id,
            type: NotificationType.ROOM_MEDIA_READY,
            title: `📸 Thư mục ảnh nhóm #${roomCode} đã sẵn sàng!`,
            message: `Tất cả ảnh (${photoCount}), video hậu trường và gif đã được tải lên thư mục lưu trữ. ⚠️ Lưu ý: Thư mục chỉ tồn tại trong 7 ngày (hết hạn ngày ${expireDateStr}), hãy bấm để tải về ngay!`,
            entity_type: 'room_album',
            entity_id: roomId,
            action_url: `/group/${roomCode}/album`,
          });
        } catch (notifErr: any) {
          this.logger.warn(`Không thể tạo notification cho ${p.account_id}: ${notifErr.message}`);
        }

        // 2. Gửi Email thông báo tới email của từng thành viên
        const email = p.account?.email;
        if (email) {
          const recipientName = p.account.username || 'Bạn';
          this.mailService
            .sendAlbumReadyEmail({
              toEmail: email,
              recipientName,
              roomCode,
              albumUrl,
              expiresAt: new Date(expiresAt),
              photoCount,
              hasVideo,
              hasGif,
            })
            .catch((mailErr) => {
              this.logger.error(`Lỗi gửi mail album cho ${email}: ${mailErr.message}`);
            });
        }
      }
    } catch (err: any) {
      this.logger.error(`Error in onRoomAllMediaReady: ${err?.message}`, err?.stack);
    }
  }
}
