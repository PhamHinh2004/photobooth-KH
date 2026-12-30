import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Repository } from 'typeorm';
import { Frame, FrameAspectRatio, SessionTypeSupported } from '../../photobooth/frames/entities/frame.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import {
  AdminChatFilterDto,
  CreateChatSessionDto,
  RequestHandoffDto,
  SendChatMessageDto,
} from './dto/chat-message.dto';
import { SuggestPoseDto } from './dto/suggest-pose.dto';
import { SuggestFrameDto } from './dto/suggest-frame.dto';
import { SuggestCaptionDto } from './dto/suggest-caption.dto';
import { AiProviderService, ChatMessagePayload } from './services/ai-provider.service';
import { PhotoboothKnowledgeService } from './services/photobooth-knowledge.service';
import { HandoffDetectorService } from './services/handoff-detector.service';
import { ChatMode, ChatSession, HandoffCategory } from './entities/chat-session.entity';
import { ChatMessage, ChatMessageRole } from './entities/chat-message.entity';
import { RequestLang } from '../../../core/utils/request-lang.util';

@Injectable()
export class ChatboxService {
  private readonly logger = new Logger(ChatboxService.name);

  constructor(
    @InjectRepository(Frame)
    private readonly frameRepository: Repository<Frame>,
    @InjectRepository(ChatSession)
    private readonly sessionRepository: Repository<ChatSession>,
    @InjectRepository(ChatMessage)
    private readonly messageRepository: Repository<ChatMessage>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Booking)
    private readonly bookingRepository: Repository<Booking>,
    private readonly aiProviderService: AiProviderService,
    private readonly knowledgeService: PhotoboothKnowledgeService,
    private readonly handoffDetector: HandoffDetectorService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Lấy danh sách các phiên trò chuyện của tài khoản
   */
  async getSessions(accountId: string) {
    const sessions = await this.sessionRepository.find({
      where: { accountId },
      order: { updatedAt: 'DESC' },
      take: 50,
      relations: {
        assignedAdmin: true,
      },
    });

    const sessionsWithMeta = await Promise.all(
      sessions.map(async (s) => {
        const lastMessage = await this.messageRepository.findOne({
          where: { sessionId: s.id },
          order: { createdAt: 'DESC' },
        });
        const messageCount = await this.messageRepository.count({
          where: { sessionId: s.id },
        });
        return {
          ...s,
          lastMessage,
          messageCount,
        };
      }),
    );

    return sessionsWithMeta;
  }

  /**
   * Tạo phiên trò chuyện mới
   */
  async createSession(
    accountId: string,
    title?: string,
    bookingId?: string,
    lang: RequestLang = 'vi',
  ) {
    const session = this.sessionRepository.create({
      accountId,
      title: title?.trim() || (lang === 'en' ? 'New conversation' : 'Cuộc trò chuyện mới'),
      bookingId: bookingId || null,
      mode: ChatMode.AI,
      lastMessageAt: new Date(),
    });
    return this.sessionRepository.save(session);
  }

  /**
   * Lấy chi tiết phiên trò chuyện kèm toàn bộ tin nhắn
   */
  async getSessionWithMessages(sessionId: string, accountId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, accountId },
      relations: {
        messages: {
          senderAccount: true,
        },
        assignedAdmin: true,
      },
      order: {
        messages: {
          createdAt: 'ASC',
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại');
    }

    return session;
  }

  /**
   * Xóa 1 phiên trò chuyện lẻ
   */
  async deleteSession(sessionId: string, accountId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, accountId },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên hội thoại');
    }

    await this.sessionRepository.remove(session);
    return { success: true, message: 'Đã xóa đoạn hội thoại' };
  }

  /**
   * Xóa toàn bộ các phiên trò chuyện của tài khoản
   */
  async deleteAllSessions(accountId: string) {
    await this.sessionRepository.delete({ accountId });
    return { success: true, message: 'Đã xóa toàn bộ lịch sử hội thoại' };
  }

  /**
   * Xóa 1 tin nhắn lẻ
   */
  async deleteMessage(messageId: string, accountId: string) {
    const message = await this.messageRepository.findOne({
      where: { id: messageId },
      relations: { session: true },
    });

    if (!message || message.session?.accountId !== accountId) {
      throw new NotFoundException('Không tìm thấy tin nhắn hoặc bạn không có quyền xóa');
    }

    await this.messageRepository.remove(message);
    return { success: true, message: 'Đã xóa tin nhắn' };
  }

  /**
   * Đánh dấu đã đọc
   */
  async markSessionRead(sessionId: string, accountId: string, isAdmin: boolean) {
    const session = await this.sessionRepository.findOne({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('Không tìm thấy phiên chat');

    if (isAdmin) {
      session.adminLastReadAt = new Date();
    } else {
      if (session.accountId !== accountId) {
        throw new ForbiddenException('Bạn không có quyền truy cập phiên chat này');
      }
      session.userLastReadAt = new Date();
    }
    await this.sessionRepository.save(session);
    return { success: true };
  }

  /**
   * User yêu cầu chuyển giao sang Admin (Handoff)
   */
  async requestHandoff(
    sessionId: string,
    accountId: string,
    dto: RequestHandoffDto,
    lang: RequestLang = 'vi',
  ) {
    const isEn = lang === 'en';
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, accountId },
      relations: { account: true },
    });

    if (!session) {
      throw new NotFoundException(
        isEn ? 'Chat session not found' : 'Không tìm thấy phiên chat',
      );
    }

    // Nếu đã ở hàng chờ hoặc đang có admin phụ trách, giữ nguyên trạng thái
    if (session.mode === ChatMode.WAITING_ADMIN || session.mode === ChatMode.ADMIN) {
      return {
        success: true,
        session,
        message: isEn
          ? 'Your support request is already being processed'
          : 'Yêu cầu của bạn đang được xử lý',
      };
    }

    session.mode = ChatMode.WAITING_ADMIN;
    session.handoffCategory = dto.category || HandoffCategory.OTHER;
    session.handoffReason =
      dto.reason ||
      (isEn
        ? 'Customer requested direct support'
        : 'Khách hàng yêu cầu hỗ trợ trực tiếp');
    session.handoffRequestedAt = new Date();
    session.lastMessageAt = new Date();
    if (dto.bookingId) session.bookingId = dto.bookingId;

    const savedSession = await this.sessionRepository.save(session);

    // Đánh dấu các tin nhắn gợi ý trước đó trong session là đã chấp nhận
    await this.messageRepository
      .createQueryBuilder()
      .update(ChatMessage)
      .set({
        metadata: () =>
          `jsonb_set(COALESCE(metadata, '{}'::jsonb), '{status}', '"accepted"')`,
      })
      .where("session_id = :sessionId AND metadata->>'type' = 'handoff_suggestion'", {
        sessionId: session.id,
      })
      .execute();

    // Tạo tin nhắn hệ thống ghi nhận
    const sysMsg = this.messageRepository.create({
      sessionId: session.id,
      role: ChatMessageRole.SYSTEM,
      content: isEn
        ? 'Your support request has been forwarded to an Admin. Please wait a moment...'
        : 'Yêu cầu hỗ trợ đã được chuyển tiếp tới Admin. Vui lòng đợi trong giây lát...',
      metadata: { event: 'handoff_requested', category: session.handoffCategory },
    });
    await this.messageRepository.save(sysMsg);

    this.eventEmitter.emit('chat.message.created', sysMsg);
    this.eventEmitter.emit('chat.session.updated', savedSession);
    this.eventEmitter.emit('chat.handoff_requested', savedSession);

    return { success: true, session: savedSession };
  }

  /**
   * User hủy yêu cầu hoặc chọn "Tiếp tục với AI"
   */
  async cancelHandoff(
    sessionId: string,
    accountId: string,
    lang: RequestLang = 'vi',
  ) {
    const isEn = lang === 'en';
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, accountId },
      relations: { assignedAdmin: true, account: true },
    });

    if (!session) {
      throw new NotFoundException(
        isEn ? 'Chat session not found' : 'Không tìm thấy phiên chat',
      );
    }

    const previousMode = session.mode;

    // Chuyển session về lại AI mode
    session.mode = ChatMode.AI;
    session.handoffRequestedAt = null;
    session.assignedAdminId = null;
    session.lastMessageAt = new Date();
    await this.sessionRepository.save(session);

    // Đánh dấu các tin nhắn gợi ý trước đó trong session là đã từ chối
    await this.messageRepository
      .createQueryBuilder()
      .update(ChatMessage)
      .set({
        metadata: () =>
          `jsonb_set(COALESCE(metadata, '{}'::jsonb), '{status}', '"declined"')`,
      })
      .where("session_id = :sessionId AND metadata->>'type' = 'handoff_suggestion'", {
        sessionId: session.id,
      })
      .execute();

    const noticeText =
      previousMode === ChatMode.ADMIN
        ? isEn
          ? 'Switched back to KH Booth AI Assistant. The live support session has ended.'
          : 'Khách hàng đã chuyển sang tiếp tục trò chuyện cùng Trợ lý AI Photobooth. Phiên hỗ trợ trực tiếp đã hoàn tất.'
        : isEn
          ? 'You have resumed chatting with KH Booth AI Assistant.'
          : 'Bạn đã tiếp tục trò chuyện cùng Trợ lý AI Photobooth.';

    const sysMsg = this.messageRepository.create({
      sessionId: session.id,
      role: ChatMessageRole.SYSTEM,
      content: noticeText,
      metadata: { event: 'handoff_cancelled', previousMode },
    });
    await this.messageRepository.save(sysMsg);

    this.eventEmitter.emit('chat.message.created', sysMsg);
    this.eventEmitter.emit('chat.session.updated', session);

    return { success: true, session };
  }

  /**
   * Xử lý tin nhắn chat của User
   */
  async handleChatMessage(
    dto: SendChatMessageDto,
    accountId?: string,
    lang: RequestLang = 'vi',
  ) {
    const isEn = lang === 'en';
    let session: ChatSession | null = null;
    let userMsg: ChatMessage | null = null;

    if (accountId) {
      if (dto.sessionId) {
        session = await this.sessionRepository.findOne({
          where: { id: dto.sessionId, accountId },
        });
      }
      if (!session) {
        const autoTitle =
          dto.message.trim().slice(0, 45) ||
          (isEn ? 'New conversation' : 'Cuộc trò chuyện mới');
        session = this.sessionRepository.create({
          accountId,
          title: autoTitle,
          bookingId: dto.bookingId || null,
          mode: ChatMode.AI,
          lastMessageAt: new Date(),
        });
        session = await this.sessionRepository.save(session);
      } else {
        if (session.title === 'Cuộc trò chuyện mới') {
          const autoTitle = dto.message.trim().slice(0, 45);
          if (autoTitle) session.title = autoTitle;
        }
        if (dto.bookingId && !session.bookingId) {
          session.bookingId = dto.bookingId;
        }
        // Nếu phiên trước đó đã được hoàn tất (RESOLVED), người dùng nhắn tiếp thì chuyển về AI mode để tiếp tục
        if (session.mode === ChatMode.RESOLVED) {
          session.mode = ChatMode.AI;
        }
        session.lastMessageAt = new Date();
        session.userLastReadAt = new Date();
        await this.sessionRepository.save(session);
      }

      // Lưu tin nhắn của User
      userMsg = this.messageRepository.create({
        sessionId: session.id,
        role: ChatMessageRole.USER,
        senderAccountId: accountId,
        content: dto.message,
      });
      await this.messageRepository.save(userMsg);

      // Phát realtime tin nhắn của User
      this.eventEmitter.emit('chat.message.created', userMsg);
    }

    // =========================================================================
    // NẾU SESSION ĐANG Ở MODE WAITING_ADMIN HOẶC ADMIN:
    // TUYỆT ĐỐI KHÔNG GỌI LLM, CHỈ THÔNG BÁO VÀ CHUYỂN REALTIME TỚI ADMIN!
    // =========================================================================
    if (session && session.mode !== ChatMode.AI) {
      this.eventEmitter.emit('chat.session.updated', session);
      if (userMsg) {
        this.eventEmitter.emit('chat.inbox.preview', {
          sessionId: session.id,
          role: userMsg.role,
          content: userMsg.content,
          createdAt: userMsg.createdAt,
        });
      }

      const isWaiting = session.mode === ChatMode.WAITING_ADMIN;
      const notificationText = isWaiting
        ? isEn
          ? 'Your message has been received. An Admin will join and reply shortly!'
          : 'Tin nhắn của bạn đã được ghi nhận. Admin sẽ tiếp nhận và phản hồi sớm nhất!'
        : isEn
          ? 'Your message has been sent directly to the Admin.'
          : 'Tin nhắn của bạn đã được gửi trực tiếp tới Admin.';

      return {
        success: true,
        reply: notificationText,
        mode: session.mode,
        sessionId: session.id,
        userMessageId: userMsg?.id,
      };
    }

    // =========================================================================
    // NẾU ĐANG Ở MODE AI: CHẠY BỘ NHẬN DIỆN TỰ ĐỘNG HANDOFF (HandoffDetector)
    // =========================================================================
    const detection = this.handoffDetector.detect(dto.message, lang);

    if (session && detection) {
      // Tầng 1: Nếu người dùng yêu cầu rõ ràng (explicit: "gặp admin", "nói chuyện với người thật")
      if (detection.isExplicit) {
        session.mode = ChatMode.WAITING_ADMIN;
        session.handoffCategory = HandoffCategory.OTHER;
        session.handoffReason = detection.reason;
        session.handoffRequestedAt = new Date();
        session.lastMessageAt = new Date();
        await this.sessionRepository.save(session);

        const sysMsg = this.messageRepository.create({
          sessionId: session.id,
          role: ChatMessageRole.SYSTEM,
          content: isEn
            ? 'Your request to speak with an Admin has been connected. A specialist will join shortly...'
            : 'Đã kết nối yêu cầu gặp Admin. Chuyên viên sẽ tham gia ngay trong giây lát...',
          metadata: { event: 'explicit_handoff_requested' },
        });
        await this.messageRepository.save(sysMsg);

        this.eventEmitter.emit('chat.message.created', sysMsg);
        this.eventEmitter.emit('chat.session.updated', session);
        this.eventEmitter.emit('chat.handoff_requested', session);

        return {
          success: true,
          reply: isEn
            ? 'Your Admin support request has been forwarded. Please wait a moment for our team!'
            : 'Yêu cầu kết nối Admin của bạn đã được chuyển đến hệ thống. Vui lòng chờ nhân viên trong giây lát!',
          mode: ChatMode.WAITING_ADMIN,
          sessionId: session.id,
          userMessageId: userMsg?.id,
          isHandoffRequested: true,
        };
      }

      // Tầng 2: Nếu phát hiện nội dung nhạy cảm (Booking, Thanh toán, Hoàn tiền, Khiếu nại)
      // Kiểm tra xem khách có vừa từ chối gần đây không (trong vòng 5 tin nhắn)
      const recentDeclined = await this.messageRepository.findOne({
        where: {
          sessionId: session.id,
        },
        order: { createdAt: 'DESC' },
      });

      const isRecentlyDeclined =
        recentDeclined?.metadata?.status === 'declined' &&
        recentDeclined?.metadata?.type === 'handoff_suggestion';

      if (!isRecentlyDeclined) {
        const suggestionText = isEn
          ? `This issue relates to: ${detection.reason}. Would you like to connect with an Admin for direct verification and support?`
          : `Vấn đề này liên quan đến ${detection.reason.toLowerCase()}. Bạn có muốn kết nối với Admin để được kiểm tra và xử lý trực tiếp không?`;

        const suggestionMsg = this.messageRepository.create({
          sessionId: session.id,
          role: ChatMessageRole.ASSISTANT,
          content: suggestionText,
          metadata: {
            type: 'handoff_suggestion',
            category: detection.category,
            reason: detection.reason,
            status: 'pending',
          },
        });
        await this.messageRepository.save(suggestionMsg);

        this.eventEmitter.emit('chat.message.created', suggestionMsg);

        return {
          success: true,
          reply: suggestionText,
          mode: session.mode,
          sessionId: session.id,
          userMessageId: userMsg?.id,
          assistantMessageId: suggestionMsg.id,
          isHandoffSuggestion: true,
          category: detection.category,
        };
      }
    }

    // =========================================================================
    // NẾU KHÔNG CẦN CHUYỂN ADMIN: TIẾN HÀNH GỌI AI NHƯ BÌNH THƯỜNG
    // (Bảo mật: LỌC BỎ TIN ADMIN VÀ TIN SYSTEM KHỎI NGỮ CẢNH GỬI LLM)
    // =========================================================================
    let selectedFrame: Frame | null = null;
    if (dto.frameId) {
      selectedFrame = await this.frameRepository.findOne({
        where: { id: dto.frameId, is_active: true },
      });
    }

    const activeFrames = await this.frameRepository.find({
      where: { is_active: true },
      take: 12,
      order: { sort_order: 'ASC' },
    });

    const framesSummary = activeFrames.map((f) => ({
      id: f.id,
      name: f.name,
      aspect_ratio: f.aspect_ratio,
      width: f.width,
      height: f.height,
      slots_count: f.layout_config?.slots?.length || 4,
      session_type: f.session_type_supported,
    }));

    const systemPrompt = isEn
      ? `You are "KH Booth AI Stylist" - an expert Photobooth AI assistant (inspired by Korean photobooths like Life4Cuts and Haru Film).
You understand studio photography, lighting, frame layouts, group coordination, and photobooth posing.
IMPORTANT: Always reply clearly in English.

AVAILABLE PHOTOBOOTH FRAMES CURRENTLY IN THE SYSTEM:
${JSON.stringify(framesSummary, null, 2)}

${
  selectedFrame
    ? `CURRENTLY SELECTED FRAME:
Name: ${selectedFrame.name} (ID: ${selectedFrame.id})
Canvas size: ${selectedFrame.width}x${selectedFrame.height}px
Aspect ratio: ${selectedFrame.aspect_ratio}
Photo slots: ${selectedFrame.layout_config?.slots?.length || 4} slots
Session mode: ${selectedFrame.session_type_supported}`
    : 'No specific frame selected yet.'
}

GUIDELINES & SAFETY RULES:
1. NEVER promise booking cancellations, refunds, or confirm specific payment statuses directly. For transaction issues, advise the user to click "Chat with Admin".
2. Format cleanly with short sections and friendly, professional phrasing in English.`
      : `Bạn là "KH Booth AI Stylist" - Trợ lý thông minh cao cấp chuyên tư vấn cho phòng chụp ảnh Photobooth (tương tự phong cách Photobooth Hàn Quốc Life4Cuts, Haru Film).
Bạn có tư duy sâu sắc về nhiếp ảnh studio, bố cục khung hình, điều phối nhóm và nắm rõ tâm lý người chụp.

DỮ LIỆU CÁC FRAME THỰC TẾ TRONG HỆ THỐNG HIỆN TẠI:
${JSON.stringify(framesSummary, null, 2)}

${
  selectedFrame
    ? `FRAME NGƯỜI DÙNG ĐANG CHỌN:
Tên: ${selectedFrame.name} (ID: ${selectedFrame.id})
Kích thước canvas: ${selectedFrame.width}x${selectedFrame.height}px
Tỷ lệ: ${selectedFrame.aspect_ratio}
Số ô ảnh (slots): ${selectedFrame.layout_config?.slots?.length || 4} ô
Hỗ trợ phiên: ${selectedFrame.session_type_supported}`
    : 'Chưa chọn frame cụ thể.'
}

NGUYÊN TẮC TƯ VẤN & BẢO MẬT:
1. KHÔNG tự ý cam kết hủy lịch, hoàn tiền hoặc khẳng định trạng thái thanh toán cụ thể. Nếu người dùng hỏi các thủ tục giao dịch này, hướng dẫn họ bấm nút "Chat với Admin".
2. Trình bày thoáng mắt, ngắn gọn, súc tích, câu cú chuyên nghiệp.`;

    const messages: ChatMessagePayload[] = [];
    if (session) {
      // Chỉ lấy tin nhắn role 'user' và 'assistant' (loại bỏ 'admin' và 'system')
      const previousMessages = await this.messageRepository
        .createQueryBuilder('m')
        .where('m.session_id = :sessionId', { sessionId: session.id })
        .andWhere('m.role IN (:...roles)', { roles: [ChatMessageRole.USER, ChatMessageRole.ASSISTANT] })
        .orderBy('m.created_at', 'DESC')
        .skip(1)
        .take(6)
        .getMany();

      previousMessages.reverse().forEach((msg) => {
        messages.push({
          role: msg.role === ChatMessageRole.ASSISTANT ? 'assistant' : 'user',
          content: msg.content,
        });
      });
    } else if (dto.history && dto.history.length > 0) {
      for (const item of dto.history.slice(-6)) {
        if (item.role === 'user' || item.role === 'assistant') {
          messages.push({ role: item.role, content: item.content });
        }
      }
    }

    let userPromptWithContext = dto.message;
    if (dto.memberCount) {
      userPromptWithContext += isEn
        ? `\n(Additional context: Number of people shooting is ${dto.memberCount})`
        : `\n(Ngữ cảnh bổ sung: Số lượng người chụp là ${dto.memberCount} người)`;
    }
    if (dto.style) {
      userPromptWithContext += isEn
        ? `\n(Preferred style: ${dto.style})`
        : `\n(Phong cách mong muốn: ${dto.style})`;
    }
    if (dto.theme) {
      userPromptWithContext += isEn
        ? `\n(Theme/Event: ${dto.theme})`
        : `\n(Chủ đề/Sự kiện: ${dto.theme})`;
    }

    messages.push({
      role: 'user',
      content: userPromptWithContext,
    });

    const aiResult = await this.aiProviderService.generateCompletionWithFallback(
      messages,
      systemPrompt,
    );

    let finalReply = '';
    let finalProvider = '';
    let finalModel = '';

    if (aiResult) {
      finalReply = aiResult.text;
      finalProvider = aiResult.provider;
      finalModel = aiResult.modelUsed;
    } else {
      finalReply = this.buildSmartFallbackResponse(dto, selectedFrame, lang);
      finalProvider = 'local_fallback';
      finalModel = 'photobooth-expert-v1';
    }

    let assistantMsg: ChatMessage | null = null;
    if (session) {
      assistantMsg = this.messageRepository.create({
        sessionId: session.id,
        role: ChatMessageRole.ASSISTANT,
        content: finalReply,
        metadata: {
          provider: finalProvider,
          modelUsed: finalModel,
        },
      });
      await this.messageRepository.save(assistantMsg);

      await this.sessionRepository.update(session.id, {
        updatedAt: new Date(),
        lastMessageAt: new Date(),
      });

      this.eventEmitter.emit('chat.message.created', assistantMsg);
    }

    return {
      success: true,
      reply: finalReply,
      provider: finalProvider,
      modelUsed: finalModel,
      sessionId: session?.id,
      userMessageId: userMsg?.id,
      assistantMessageId: assistantMsg?.id,
      context: {
        frameId: selectedFrame?.id,
        frameName: selectedFrame?.name,
        memberCount: dto.memberCount,
      },
    };
  }

  // =========================================================================
  // ADMIN CHAT MANAGEMENT METHODS (HỖ TRỢ TRANG ADMIN DẠNG ZALO)
  // =========================================================================

  /**
   * Thống kê tóm tắt cho Admin
   */
  async getAdminChatSummary(adminId: string) {
    const waitingCount = await this.sessionRepository.count({
      where: { mode: ChatMode.WAITING_ADMIN },
    });

    const myActiveCount = await this.sessionRepository.count({
      where: { mode: ChatMode.ADMIN, assignedAdminId: adminId },
    });

    const resolvedCount = await this.sessionRepository.count({
      where: { mode: ChatMode.RESOLVED },
    });

    const allActiveCount = await this.sessionRepository.count();

    return {
      waitingCount,
      myActiveCount,
      resolvedCount,
      allActiveCount,
    };
  }

  /**
   * Lấy danh sách cuộc trò chuyện cho Admin (Bộ lọc, phân trang, tìm kiếm)
   */
  async getAdminChatSessions(filter: AdminChatFilterDto, currentAdminId: string) {
    const qb = this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.account', 'account')
      .leftJoinAndSelect('account.customer', 'customer')
      .leftJoinAndSelect('session.assignedAdmin', 'assignedAdmin');

    if (filter.mode) {
      qb.andWhere('session.mode = :mode', { mode: filter.mode });
    }

    if (filter.assigned === 'me') {
      qb.andWhere('session.assigned_admin_id = :adminId', { adminId: currentAdminId });
    } else if (filter.assigned === 'unassigned') {
      qb.andWhere('session.assigned_admin_id IS NULL');
    }

    if (filter.category) {
      qb.andWhere('session.handoff_category = :category', { category: filter.category });
    }

    if (filter.search) {
      qb.andWhere(
        '(session.title ILIKE :search OR account.username ILIKE :search OR account.email ILIKE :search OR customer.full_name ILIKE :search)',
        { search: `%${filter.search}%` },
      );
    }

    // Nếu lọc theo waiting_admin: Ưu tiên cuộc gọi chờ lâu nhất trước (FIFO)
    if (filter.mode === ChatMode.WAITING_ADMIN) {
      qb.orderBy('session.handoff_requested_at', 'ASC');
    } else if (filter.mode === ChatMode.RESOLVED) {
      qb.orderBy('session.resolved_at', 'DESC', 'NULLS LAST');
      qb.addOrderBy('session.updated_at', 'DESC');
    } else {
      qb.orderBy('session.last_message_at', 'DESC');
    }

    const page = filter.page || 1;
    const limit = filter.limit || 30;
    qb.skip((page - 1) * limit).take(limit);

    const [items, total] = await qb.getManyAndCount();

    // Lấy tin nhắn cuối cùng cho từng session để hiển thị snippet preview như Zalo
    const sessionsWithLastMessage = await Promise.all(
      items.map(async (s) => {
        const lastMessage = await this.messageRepository.findOne({
          where: { sessionId: s.id },
          order: { createdAt: 'DESC' },
        });

        // Kiểm tra xem có tin nhắn mới mà admin chưa đọc hay không
        let hasUnread = false;
        if (lastMessage && s.adminLastReadAt) {
          hasUnread = new Date(lastMessage.createdAt) > new Date(s.adminLastReadAt);
        } else if (lastMessage && !s.adminLastReadAt) {
          hasUnread = true;
        }

        return {
          ...s,
          lastMessage,
          hasUnread,
        };
      }),
    );

    return {
      data: sessionsWithLastMessage,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Xem chi tiết hội thoại: Lịch sử tin nhắn + Hồ sơ khách hàng + Thông tin Booking liên quan
   */
  async getAdminSessionDetails(sessionId: string, adminId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: {
        account: { customer: true },
        assignedAdmin: true,
        messages: {
          senderAccount: { customer: true },
        },
      },
      order: {
        messages: {
          createdAt: 'ASC',
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy phiên trò chuyện');
    }

    // Cập nhật timestamp admin đã đọc
    session.adminLastReadAt = new Date();
    await this.sessionRepository.save(session);

    // Lấy thông tin đơn đặt lịch liên quan nếu có
    let linkedBooking: any = null;
    if (session.bookingId) {
      linkedBooking = await this.bookingRepository.findOne({
        where: { id: session.bookingId },
      });
    }

    return {
      session,
      linkedBooking,
    };
  }

  /**
   * Admin bấm "Nhận cuộc trò chuyện" (Atomic Claim)
   */
  async claimSession(sessionId: string, adminId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
    });

    if (!session) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    if (session.mode === ChatMode.AI) {
      throw new BadRequestException('Khách hàng đang tương tác cùng AI và chưa gửi yêu cầu hỗ trợ.');
    }

    if (
      session.mode === ChatMode.ADMIN &&
      session.assignedAdminId &&
      session.assignedAdminId !== adminId
    ) {
      throw new ConflictException('Cuộc trò chuyện đã có Admin khác tiếp nhận.');
    }

    session.mode = ChatMode.ADMIN;
    session.assignedAdminId = adminId;
    session.adminLastReadAt = new Date();
    await this.sessionRepository.save(session);

    const admin = await this.accountRepository.findOne({ where: { id: adminId } });
    const adminName = admin?.username || 'Admin';

    const sysMsg = this.messageRepository.create({
      sessionId,
      role: ChatMessageRole.SYSTEM,
      content: `Admin (${adminName}) đã tham gia cuộc trò chuyện và bắt đầu hỗ trợ bạn.`,
      metadata: { event: 'admin_joined', adminId, adminName },
    });
    await this.messageRepository.save(sysMsg);

    const updatedSession = await this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: { assignedAdmin: true, account: true },
    });

    if (updatedSession) {
      this.eventEmitter.emit('chat.message.created', sysMsg);
      this.eventEmitter.emit('chat.session.updated', updatedSession);
    }

    return {
      success: true,
      message: 'Tiếp nhận cuộc trò chuyện thành công',
      session: updatedSession,
    };
  }

  /**
   * Admin trả cuộc trò chuyện về lại hàng chờ
   */
  async releaseSession(sessionId: string, adminId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
    });

    if (!session) throw new NotFoundException('Không tìm thấy cuộc trò chuyện');

    if (session.mode === ChatMode.AI) {
      throw new BadRequestException('Cuộc trò chuyện đang ở chế độ Trợ lý AI.');
    }

    session.mode = ChatMode.WAITING_ADMIN;
    session.assignedAdminId = null;
    session.handoffRequestedAt = new Date();
    await this.sessionRepository.save(session);

    const sysMsg = this.messageRepository.create({
      sessionId,
      role: ChatMessageRole.SYSTEM,
      content: 'Admin đã chuyển cuộc trò chuyện về lại hàng chờ tiếp nhận.',
      metadata: { event: 'admin_released' },
    });
    await this.messageRepository.save(sysMsg);

    this.eventEmitter.emit('chat.message.created', sysMsg);
    this.eventEmitter.emit('chat.session.updated', session);

    return { success: true, message: 'Đã trả cuộc trò chuyện về lại hàng chờ' };
  }

  /**
   * Admin bấm "Kết thúc tư vấn" (Resolve)
   */
  async resolveSession(sessionId: string, adminId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: { assignedAdmin: true, account: true },
    });

    if (!session) throw new NotFoundException('Không tìm thấy cuộc trò chuyện');

    if (session.mode === ChatMode.AI) {
      throw new BadRequestException('Cuộc trò chuyện đang ở chế độ Trợ lý AI.');
    }

    session.mode = ChatMode.RESOLVED;
    session.resolvedAt = new Date();
    if (!session.assignedAdminId) {
      session.assignedAdminId = adminId;
    }
    session.handoffRequestedAt = null;
    await this.sessionRepository.save(session);

    const admin = await this.accountRepository.findOne({ where: { id: adminId } });
    const adminName = admin?.username || 'Admin';

    const sysMsg = this.messageRepository.create({
      sessionId,
      role: ChatMessageRole.SYSTEM,
      content: `Cuộc tư vấn với Admin (${adminName}) đã hoàn tất. Bạn có thể tiếp tục trò chuyện cùng Trợ lý AI Photobooth!`,
      metadata: { event: 'resolved', adminId, adminName },
    });
    await this.messageRepository.save(sysMsg);

    this.eventEmitter.emit('chat.message.created', sysMsg);
    this.eventEmitter.emit('chat.session.updated', session);

    return { success: true, message: 'Đã hoàn tất cuộc tư vấn', session };
  }

  /**
   * Admin gửi tin nhắn tới khách hàng
   */
  async sendAdminMessage(sessionId: string, adminId: string, content: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
      relations: { account: true },
    });

    if (!session) throw new NotFoundException('Không tìm thấy cuộc trò chuyện');

    if (session.mode === ChatMode.AI) {
      throw new BadRequestException('Khách hàng đang ở chế độ Trợ lý AI, không thể gửi tin nhắn.');
    }

    // Lưu tin nhắn
    const adminMsg = this.messageRepository.create({
      sessionId: session.id,
      role: ChatMessageRole.ADMIN,
      senderAccountId: adminId,
      content: content.trim(),
    });
    const savedMsg = await this.messageRepository.save(adminMsg);

    session.lastMessageAt = new Date();
    session.adminLastReadAt = new Date();
    await this.sessionRepository.save(session);

    // Emit event realtime
    this.eventEmitter.emit('chat.message.created', savedMsg);
    this.eventEmitter.emit('chat.session.updated', session);

    // Thông báo cho User nếu đang offline
    this.eventEmitter.emit('chat.admin_replied', {
      session,
      message: savedMsg,
    });

    return savedMsg;
  }

  // =========================================================================
  // CÁC TÍNH NĂNG GỢI Ý CỦA PHOTOBOOTH (POSE, FRAME, CAPTION...)
  // =========================================================================

  async suggestPose(dto: SuggestPoseDto, lang: RequestLang = 'vi') {
    const isEn = lang === 'en';
    let frame: Frame | null = null;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      dto.frameIdOrRatio,
    );

    if (isUuid) {
      frame = await this.frameRepository.findOne({
        where: { id: dto.frameIdOrRatio },
      });
    }

    const ratioStr = frame?.aspect_ratio || dto.frameIdOrRatio || '4x2';

    const systemPrompt = isEn
      ? `You are a professional Photobooth creative director and stylist. Build a complete shot-by-shot posing script in English.
Rules:
- Number of people: ${dto.memberCount}
- Frame aspect ratio: ${ratioStr} (if 4x2 or 2x4, plan 8 shots across 2 rounds)
- Style: ${dto.style || 'fun'}
- Requirements: Specify standing/seated formation, facial expressions, hand gestures, and framing tips so nobody gets blocked.`
      : `Bạn là đạo diễn hình ảnh và Stylist chuyên nghiệp của Photobooth. Hãy xây dựng một kịch bản tạo dáng (Posing Script) hoàn chỉnh từng shot chụp.
Quy tắc:
- Số người: ${dto.memberCount} người
- Tỷ lệ khung: ${ratioStr} (Nếu 4x2 hoặc 2x4 thì là 8 shot chia làm 2 hiệp)
- Phong cách: ${dto.style || 'Vui vẻ'}
- Yêu cầu: Nêu rõ vị trí đứng/ngồi của từng bạn, biểu cảm mặt, cử chỉ tay và mẹo để không che khuất nhau.`;

    const aiResult = await this.aiProviderService.generateCompletionWithFallback(
      [
        {
          role: 'user',
          content: isEn
            ? `Create a detailed posing script in English for ${dto.memberCount} people using a ${ratioStr} frame, style ${dto.style || 'fun'}.${dto.notes ? ` Notes: ${dto.notes}` : ''}`
            : `Hãy lập kịch bản pose chi tiết cho nhóm ${dto.memberCount} người chụp với frame ${ratioStr}, phong cách ${dto.style}. ${dto.notes ? `Ghi chú thêm: ${dto.notes}` : ''}`,
        },
      ],
      systemPrompt,
    );

    const structuredFallback = this.knowledgeService.generatePoseScript(
      ratioStr,
      dto.memberCount,
      dto.style,
      lang,
    );

    return {
      success: true,
      frame: frame ? { id: frame.id, name: frame.name, aspect_ratio: frame.aspect_ratio } : null,
      aiAnalysis: aiResult?.text || null,
      structuredScript: structuredFallback,
      provider: aiResult?.provider || 'local_fallback',
    };
  }

  async suggestFrame(dto: SuggestFrameDto, lang: RequestLang = 'vi') {
    const isEn = lang === 'en';
    const qb = this.frameRepository.createQueryBuilder('frame').where('frame.is_active = true');

    if (dto.sessionType) {
      qb.andWhere(
        '(frame.session_type_supported = :st OR frame.session_type_supported = :both)',
        { st: dto.sessionType, both: SessionTypeSupported.BOTH },
      );
    }

    const activeFrames = await qb.orderBy('frame.rating', 'DESC').getMany();

    const analyzedFrames = activeFrames.map((frame) => {
      const analysis = this.knowledgeService.analyzeFrame(frame, lang);
      let suitabilityScore = 7;
      let suitabilityReason = '';

      if (dto.memberCount === 1) {
        suitabilityScore = analysis.suitability.single.score;
        suitabilityReason = analysis.suitability.single.reason;
      } else if (dto.memberCount <= 3) {
        suitabilityScore = analysis.suitability.group2to3.score;
        suitabilityReason = analysis.suitability.group2to3.reason;
      } else {
        suitabilityScore = analysis.suitability.group4plus.score;
        suitabilityReason = analysis.suitability.group4plus.reason;
      }

      return {
        id: frame.id,
        name: frame.name,
        aspect_ratio: frame.aspect_ratio,
        image_url: frame.image_url,
        dimensions: { width: frame.width, height: frame.height },
        slotsCount: analysis.slotsCount,
        rating: frame.rating,
        suitabilityScore,
        suitabilityReason,
        recommendationNote: analysis.recommendationNote,
      };
    });

    analyzedFrames.sort((a, b) => b.suitabilityScore - a.suitabilityScore);

    return {
      success: true,
      memberCount: dto.memberCount,
      recommendedFrames: analyzedFrames.slice(0, 5),
      advice: isEn
        ? dto.memberCount >= 4
          ? 'For groups of 4 or more, 4x2, 2x4, or 3x2 grid frames are best so everyone fits comfortably without obscuring faces.'
          : 'For solo shoots or duos, classic 1x4 vertical strips and 2x2 square grids showcase facial expressions cleanly.'
        : dto.memberCount >= 4
          ? 'Đối với nhóm 4 người trở lên, các frame dạng lưới 4x2, 2x4 hoặc 3x2 là lựa chọn tối ưu nhất để tránh che mặt và tạo nhiều khoảnh khắc đáng nhớ.'
          : 'Đối với chụp đơn hoặc đôi bạn thân, các frame dải 1x4 (Strip) và lưới 2x2 vuông sẽ tôn trọn biểu cảm và góc mặt cận cảnh.',
    };
  }

  async suggestCaption(dto: SuggestCaptionDto, lang: RequestLang = 'vi') {
    const isEn = lang === 'en';
    const systemPrompt = isEn
      ? `You are a social-media copywriter for TikTok, Instagram, Threads, and Facebook specializing in photobooth moments.
Write 3–4 catchy English captions for theme "${dto.concept}", mood ${dto.mood}.
Include short punchy options, playful/witty lines, and trending hashtags.`
      : `Bạn là chuyên gia sáng tạo nội dung mạng xã hội (TikTok, Instagram, Threads, Facebook) chuyên về photobooth.
Hãy viết 3-4 captions cực chất, hấp dẫn theo chủ đề: "${dto.concept}", phong cách: ${dto.mood}.
Bao gồm cả phiên bản ngắn gọn, phiên bản hài hước/thả thính và bộ hashtags thịnh hành.`;

    const aiResult = await this.aiProviderService.generateCompletionWithFallback(
      [
        {
          role: 'user',
          content: isEn
            ? `Write English photobooth captions for concept: ${dto.concept}, mood: ${dto.mood}, keywords: ${dto.keywords || 'none'}`
            : `Viết caption photobooth cho concept: ${dto.concept}, mood: ${dto.mood}, keywords: ${dto.keywords || 'không có'}`,
        },
      ],
      systemPrompt,
    );

    const fallbackCaptions = this.knowledgeService.generateCaptions(
      dto.concept,
      dto.mood,
      dto.memberCount,
      lang,
    );

    return {
      success: true,
      aiCaptions: aiResult?.text || null,
      suggestedTemplates: fallbackCaptions.captions,
      provider: aiResult?.provider || 'local_fallback',
    };
  }

  async getFrameSpecsAnalysis(frameId: string, lang: RequestLang = 'vi') {
    const isEn = lang === 'en';
    const frame = await this.frameRepository.findOne({
      where: { id: frameId },
    });

    if (!frame) {
      throw new NotFoundException(
        isEn ? 'Frame not found' : 'Không tìm thấy khung ảnh',
      );
    }

    const analysis = this.knowledgeService.analyzeFrame(frame, lang);

    return {
      success: true,
      frame: {
        id: frame.id,
        name: frame.name,
        width: frame.width,
        height: frame.height,
        aspect_ratio: frame.aspect_ratio,
        session_type_supported: frame.session_type_supported,
        rating: frame.rating,
        slots: frame.layout_config?.slots || [],
      },
      analysis,
    };
  }

  private buildSmartFallbackResponse(
    dto: SendChatMessageDto,
    frame: Frame | null,
    lang: RequestLang = 'vi',
  ): string {
    const isEn = lang === 'en';
    const msgLower = dto.message.toLowerCase();

    if (msgLower.includes('caption') || msgLower.includes('stt') || msgLower.includes('status')) {
      const caps = this.knowledgeService.generateCaptions(dto.message, undefined, dto.memberCount, lang);
      return (isEn ? `### 📸 Trending Photobooth Captions:\n\n` : `### 📸 Gợi ý Caption Bắt Trend cho Bộ Ảnh:\n\n`) +
        caps.captions.map((c, i) => `**${i + 1}. ${c.title}:**\n> "${c.text}"\n*Hashtags:* ${c.hashtags.join(' ')}\n`).join('\n');
    }

    if (
      msgLower.includes('pose') ||
      msgLower.includes('posing') ||
      msgLower.includes('dáng') ||
      msgLower.includes('tạo dáng') ||
      msgLower.includes('chụp')
    ) {
      const ratio = frame?.aspect_ratio || (dto.memberCount && dto.memberCount >= 4 ? '4x2' : '2x2');
      const script = this.knowledgeService.generatePoseScript(ratio, dto.memberCount || 4, dto.style, lang);

      return `### 🎬 ${script.title}\n\n` +
        `**${isEn ? 'Overview' : 'Tổng quan'}:** ${script.overview}\n\n` +
        script.rounds.map(r => `#### 🌟 ${r.description}\n` +
          r.shots.map(s => `- **Shot ${s.shotNumber} (${s.poseName}):** ${s.instructions}\n  💡 *${isEn ? 'Tip' : 'Mẹo'}:* ${s.tip}`).join('\n')
        ).join('\n\n') +
        `\n\n#### 📌 ${isEn ? 'General Tips' : 'Lời khuyên chung'}:\n` + script.generalTips.map(t => `- ${t}`).join('\n');
    }

    if (msgLower.includes('frame') || msgLower.includes('khung') || msgLower.includes('chọn') || msgLower.includes('choose')) {
      if (isEn) {
        return `### 🖼️ Frame Advisor:\n\n` +
          `1. **For solo shoots (1 person):**\n` +
          `   - Recommended: **1x4 Strip Frame** or **2x2 Square Grid**.\n` +
          `   - Why: Keeps the focus on close-up expressions across 4 distinct angles without wasted space.\n\n` +
          `2. **For groups of 4+ friends:**\n` +
          `   - Recommended: **4x2 Frame** (8 shots) or **3x2 Frame** (6 shots).\n` +
          `   - Why: A 4x2 frame lets your crew split naturally into 2 rounds of 4 shots—mixing group shots and duos cleanly without blocking anyone's face.\n\n` +
          `Share your preferred style (fun, cool, editorial) or group size and I will build a custom script for you!`;
      }

      return `### 🖼️ Tư vấn Chọn Khung Ảnh (Frame Advisor):\n\n` +
        `1. **Nếu bạn chụp 1 người (Đơn):**\n` +
        `   - Khuyên dùng: **Frame 1x4 (Strip)** hoặc **Frame 2x2 vuông**.\n` +
        `   - Lý do: Tôn cận cảnh gương mặt, dễ bắt trọn 4 góc mặt thần thái mà không bị loãng khung hình.\n\n` +
        `2. **Nếu chụp nhóm 4 người:**\n` +
        `   - Khuyên dùng: **Frame 4x2** (8 ô ảnh) hoặc **Frame 3x2** (6 ô).\n` +
        `   - Lý do: Với nhóm 4 người, Frame 4x2 cho phép chia làm 2 hiệp chụp (mỗi hiệp 4 shot). Cả 4 bạn có thể vừa chụp tập thể vừa chia cặp đôi 2-2 cực kỳ đa dạng và không lo bị che khuất mặt nhau!\n\n` +
        `Bạn có thể gửi ID frame cụ thể hoặc nhắn mình phong cách (vui vẻ, ngầu, nghiêm túc) để mình lên kịch bản chi tiết nhé!`;
    }

    if (isEn) {
      return `Hello! I'm **KH Booth AI Stylist** 📸✨\n\n` +
        `I can help you with:\n` +
        `- 🎯 **Frame Selection**: Best templates for solo shoots or groups (1x4 Strip, 2x2, 4x2).\n` +
        `- 🕺 **Shot-by-Shot Pose Scripts**: Step-by-step group formations and expressions for any vibe.\n` +
        `- ✍️ **Captions & Hashtags**: Trendy English, Gen Z, or bilingual social captions.\n` +
        `- 📐 **Frame Specs**: Canvas dimensions, aspect ratios, and slot suitability.\n\n` +
        `Try asking: *"Suggest 4-person group poses for a 4x2 frame in a fun style"*!`;
    }

    return `Chào bạn! Mình là **KH Booth AI Stylist** 📸✨\n\n` +
      `Mình có thể hỗ trợ bạn:\n` +
      `- 🎯 **Tư vấn chọn Frame**: Chọn khung chuẩn cho chụp đơn hoặc nhóm 4 người (như Frame 4x2, 2x2, 1x4).\n` +
      `- 🕺 **Kịch bản Pose chi tiết**: Hướng dẫn tạo dáng từng shot theo lượt, phân công người ngồi/đứng theo style vui vẻ, ngầu hay nghiêm túc.\n` +
      `- ✍️ **Viết Caption & Hashtags**: Caption thả thính, hài hước, Gen Z cho bài đăng.\n` +
      `- 📐 **Phân tích thông số kỹ thuật Frame**: Chiều rộng, chiều cao, kích thước slot.\n\n` +
      `Bạn hãy thử hỏi: *"Gợi ý cho mình pose chụp nhóm 4 người với frame 4x2 style vui vẻ"* nhé!`;
  }
}
