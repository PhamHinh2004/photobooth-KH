import {
  ConflictException,
  Injectable,
  BadRequestException,
  ForbiddenException,
  GoneException,
  NotFoundException,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'crypto';

import { Room, RoomStatus } from './entities/room.entity';
import { RoomParticipant, ParticipantStatus } from './entities/room-participant.entity';
import {
  RoomSharedDocument,
  SharedDocumentStatus,
  SharedEditDraft,
  SharedEditObject,
} from './entities/room-shared-document.entity';
import { Frame } from '../frames/entities/frame.entity';
import { CreateRoomDto } from './dto/create-room.dto';
import { RoomFrameSelectionStore } from './room-frame-selection.store';
import { RoomCaptureStore, RoomEditPolicy, RoomMediaIds } from './room-capture.store';
import { StorageService } from '../storage/storage.service';
import { Photo, MediaType, PhotoStatus } from '../photos/entities/photo.entity';
import { SessionResult, SessionResultStatus, SessionType } from '../session-results/entities/session-result.entity';
import { CustomersService } from '../customers/customers.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { Recording } from '../recordings/entities/recording.entity';
import { Gif } from '../gifs/entities/gif.entity';

import { AccessToken, RoomServiceClient, TrackSource, TrackType } from 'livekit-server-sdk';

const GROUP_COUNTDOWN_SECONDS = 10;
const GROUP_ROUND_BREAK_SECONDS = 2;
const DEFAULT_SHARED_EDIT_DURATION_SECONDS = 180;
const MIN_SHARED_EDIT_DURATION_SECONDS = 10;
const MAX_SHARED_EDIT_DURATION_SECONDS = 3600;

type RoomVoiceEndReason =
  | 'room_expired'
  | 'room_completed'
  | 'shared_edit_finalized'
  | 'shared_edit_expired';

function getSharedEditDurationMs(): number {
  const raw = process.env.SHARED_EDIT_DURATION_SECONDS;
  if (raw === undefined || raw === '') {
    return DEFAULT_SHARED_EDIT_DURATION_SECONDS * 1000;
  }
  const parsed = Number(raw);
  if (
    !Number.isFinite(parsed) ||
    parsed < MIN_SHARED_EDIT_DURATION_SECONDS ||
    parsed > MAX_SHARED_EDIT_DURATION_SECONDS
  ) {
    return DEFAULT_SHARED_EDIT_DURATION_SECONDS * 1000;
  }
  return Math.round(parsed) * 1000;
}
const SHARED_STICKERS = new Set([
  '✨', '❤️', '🌸', '🌼', '🌈', '⭐', '💖', '🦋', '👑', '🎀',
  '📸', '🎉', '🍒', '🍓', '🧸', '☀️', '🌙', '🔥', '💫', '🪩',
]);
const SHARED_TEXT_FONTS = new Set([
  'Arial', 'Georgia', 'Trebuchet MS', 'Courier New', 'cursive', 'serif', 'sans-serif', 'monospace',
  'Be Vietnam Pro', 'Roboto', 'Montserrat', 'Poppins', 'Nunito', 'Quicksand', 'Lato', 'Inter', 'DM Sans',
  'Outfit', 'Josefin Sans', 'Playfair Display', 'Lora', 'Merriweather', 'Cormorant Garamond', 'Bodoni Moda',
  'DM Serif Display', 'Dancing Script', 'Pacifico', 'Caveat', 'Great Vibes', 'Sacramento', 'Satisfy',
  'Lobster', 'Bungee', 'Righteous', 'Bebas Neue', 'Abril Fatface', 'Fredoka', 'Lilita One',
]);

type SharedEditOperation =
  | { type: 'add'; object: SharedEditDraft }
  | { type: 'update'; id: string; props: Record<string, unknown> }
  | { type: 'remove'; id: string };

function getPngDimensions(buffer: Buffer) {
  if (buffer.length < 24 ||
    buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
    buffer.subarray(12, 16).toString('ascii') !== 'IHDR') {
    return null;
  }
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

interface CaptureSequence {
  currentRound: number;
  totalRounds: number;
  totalSlots: number;
  complete: boolean;
  capturesByRound: Map<number, Set<string>>;
  pendingByRound: Map<number, Set<string>>;
  timer: ReturnType<typeof setTimeout> | null;
}

@Injectable()
export class RoomsService implements OnModuleDestroy {
  private readonly logger = new Logger(RoomsService.name);
  private readonly captureSequences = new Map<string, CaptureSequence>();
  private readonly editPreparationByRoom = new Map<string, Set<string>>();
  private readonly editMediaByRoom = new Map<string, { recordingId?: string; gifId?: string }>();
  private readonly sharedEditTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly voiceEndedRooms = new Set<string>();

  constructor(
    @InjectRepository(Room) private readonly roomRepository: Repository<Room>,
    @InjectRepository(RoomParticipant) private readonly participantRepository: Repository<RoomParticipant>,
    @InjectRepository(RoomSharedDocument) private readonly sharedDocumentRepository: Repository<RoomSharedDocument>,
    @InjectRepository(Recording) private readonly recordingRepository: Repository<Recording>,
    @InjectRepository(Gif) private readonly gifRepository: Repository<Gif>,
    @InjectRepository(Frame) private readonly frameRepository: Repository<Frame>,
    @InjectRepository(Photo) private readonly photoRepository: Repository<Photo>,
    @InjectRepository(SessionResult) private readonly sessionResultRepository: Repository<SessionResult>,
    private readonly storageService: StorageService,
    private readonly frameSelectionStore: RoomFrameSelectionStore,
    private readonly captureStore: RoomCaptureStore,
    private readonly eventEmitter: EventEmitter2,
    private readonly customersService: CustomersService,
    private readonly subscriptionsService: SubscriptionsService,
  ) { }

  onModuleDestroy() {
    for (const timer of this.sharedEditTimers.values()) {
      clearTimeout(timer);
    }
    this.sharedEditTimers.clear();
    for (const sequence of this.captureSequences.values()) {
      if (sequence.timer) clearTimeout(sequence.timer);
    }
  }

  private resolveLivekitHttpUrl(rawUrl?: string): string | null {
    if (!rawUrl) return null;
    if (rawUrl.startsWith('wss://')) return `https://${rawUrl.slice('wss://'.length)}`;
    if (rawUrl.startsWith('ws://')) return `http://${rawUrl.slice('ws://'.length)}`;
    if (rawUrl.startsWith('https://') || rawUrl.startsWith('http://')) return rawUrl;
    return null;
  }

  private createLivekitRoomService(): RoomServiceClient | null {
    const httpUrl = this.resolveLivekitHttpUrl(process.env.LIVEKIT_URL);
    const apiKey = process.env.LIVEKIT_API_KEY;
    const apiSecret = process.env.LIVEKIT_API_SECRET;
    if (!httpUrl || !apiKey || !apiSecret) return null;
    return new RoomServiceClient(httpUrl, apiKey, apiSecret);
  }

  private async getVoiceEligibility(room: Room): Promise<{ voiceAllowed: boolean; reason: RoomVoiceEndReason | null }> {
    if (room.status === RoomStatus.EXPIRED) {
      return { voiceAllowed: false, reason: 'room_expired' };
    }
    if (room.status === RoomStatus.COMPLETED) {
      return { voiceAllowed: false, reason: 'room_completed' };
    }
    const policy =
      typeof this.captureStore?.getEditPolicy === 'function'
        ? await this.captureStore.getEditPolicy(room.room_code)
        : 'all_participants';
    if (policy === 'collaborative' && typeof this.sharedDocumentRepository?.findOne === 'function') {
      const sharedDocument = await this.sharedDocumentRepository.findOne({ where: { roomId: room.id } });
      if (sharedDocument) {
        if (sharedDocument.status === SharedDocumentStatus.FINALIZED) {
          return { voiceAllowed: false, reason: 'shared_edit_finalized' };
        }
        if (Date.now() >= sharedDocument.editEndsAt.getTime()) {
          return { voiceAllowed: false, reason: 'shared_edit_expired' };
        }
      }
    }
    return { voiceAllowed: true, reason: null };
  }

  private clearSharedEditTimer(roomId: string) {
    const existing = this.sharedEditTimers.get(roomId);
    if (existing) {
      clearTimeout(existing);
      this.sharedEditTimers.delete(roomId);
    }
  }

  private scheduleSharedEditExpiration(roomId: string, editEndsAt: Date) {
    this.clearSharedEditTimer(roomId);
    const delayMs = Math.max(0, editEndsAt.getTime() - Date.now());
    const timer = setTimeout(() => {
      void this.handleSharedEditExpired(roomId).catch((error: unknown) => {
        this.logger.warn(
          `Không thể xử lý hết hạn phiên chỉnh sửa chung ${roomId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
    }, delayMs);
    timer.unref?.();
    this.sharedEditTimers.set(roomId, timer);
  }

  async handleSharedEditExpired(roomId: string) {
    this.clearSharedEditTimer(roomId);
    if (typeof this.sharedDocumentRepository?.findOne !== 'function') return;
    const document = await this.sharedDocumentRepository.findOne({ where: { roomId } });
    if (!document || document.status === SharedDocumentStatus.FINALIZED) return;
    if (Date.now() < document.editEndsAt.getTime()) {
      this.scheduleSharedEditExpiration(roomId, document.editEndsAt);
      return;
    }

    if (typeof this.eventEmitter?.emit === 'function') {
      this.eventEmitter.emit('room.shared_edit_expired', {
        roomId,
        editEndsAt: document.editEndsAt.toISOString(),
        serverNow: new Date().toISOString(),
      });
    }
    await this.endRoomVoice(roomId, 'shared_edit_expired');
  }

  private async endRoomVoice(roomId: string, reason: RoomVoiceEndReason) {
    this.clearSharedEditTimer(roomId);
    const alreadyEnded = this.voiceEndedRooms.has(roomId);
    this.voiceEndedRooms.add(roomId);

    if (typeof this.eventEmitter?.emit === 'function') {
      this.eventEmitter.emit('room.voice_ended', {
        roomId,
        reason,
        endedAt: new Date().toISOString(),
      });
    }

    if (alreadyEnded) return;

    const roomService = this.createLivekitRoomService();
    if (!roomService) return;

    try {
      const participants = await roomService.listParticipants(roomId);
      await Promise.allSettled(
        participants.map(async (participant) => {
          const audioTracks = (participant.tracks ?? []).filter(
            (track) => track.type === TrackType.AUDIO || track.source === TrackSource.MICROPHONE,
          );
          for (const track of audioTracks) {
            if (!track.muted && track.sid) {
              await roomService.mutePublishedTrack(roomId, participant.identity, track.sid, true).catch(() => undefined);
            }
          }
          await roomService.updateParticipant(roomId, participant.identity, {
            permission: {
              canSubscribe: true,
              canPublish: true,
              canPublishData: true,
              canPublishSources: [TrackSource.CAMERA],
            },
          });
        }),
      );
    } catch (error) {
      this.logger.debug(
        `Bỏ qua thu hồi mic LiveKit cho phòng ${roomId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async getLivekitToken(roomId: string, accountId: string) {
    await this.expireLobbyIfNeeded(roomId);
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    if (room.status === RoomStatus.EXPIRED) throw new GoneException('Thời gian chờ phòng đã hết');
    if (room.status === RoomStatus.COMPLETED) throw new GoneException('Phiên chụp nhóm đã kết thúc');

    const participant = await this.participantRepository.findOne({
      where: { room_id: roomId, account_id: accountId },
      relations: { account: true }
    });
    if (!participant) throw new ForbiddenException('Bạn không ở trong phòng này');

    const { voiceAllowed, reason } = await this.getVoiceEligibility(room);

    const at = new AccessToken(process.env.LIVEKIT_API_KEY, process.env.LIVEKIT_API_SECRET, {
      identity: `${accountId}:${randomUUID()}`,
      name: participant.account.username || 'Anonymous',
    });

    at.addGrant({
      roomJoin: true,
      room: room.id,
      canPublish: true,
      canSubscribe: true,
      canPublishSources: voiceAllowed
        ? [TrackSource.CAMERA, TrackSource.MICROPHONE]
        : [TrackSource.CAMERA],
    });

    return {
      token: await Promise.resolve(at.toJwt()),
      url: process.env.LIVEKIT_URL,
      voiceAllowed,
      voiceEndReason: reason,
    };
  }

  async create(hostAccountId: string, dto: CreateRoomDto) {
    const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // TTL 1 hour by default

    const room = this.roomRepository.create({
      room_code: roomCode,
      name: dto.name?.trim() || 'Phòng nhóm',
      host_account_id: hostAccountId,
      max_participants: dto.max_participants,
      countdown_seconds: dto.countdown_seconds || 5,
      lobby_timeout_seconds: dto.lobby_timeout_seconds ?? 120,
      lobby_expires_at: null,
      status: RoomStatus.SETUP,
      expires_at: expiresAt,
    });

    await this.roomRepository.save(room);
    await this.captureStore.setEditPolicy(room.room_code, 'all_participants', Math.max(600, Math.ceil((expiresAt.getTime() - Date.now()) / 1000)));

    // Host joins automatically
    const participant = this.participantRepository.create({
      room_id: room.id,
      account_id: hostAccountId,
      is_host: true,
      status: ParticipantStatus.JOINED,
      slot_index: 0,
    });
    await this.participantRepository.save(participant);

    return room;
  }

  async getByCode(code: string) {
    const existingRoom = await this.roomRepository.findOne({ where: { room_code: code } });
    if (!existingRoom) throw new NotFoundException('Phòng không tồn tại');

    await this.expireLobbyIfNeeded(existingRoom.id);

    const room = await this.roomRepository.findOne({ where: { id: existingRoom.id } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');

    const participants = await this.participantRepository.find({
      where: { room_id: room.id },
      relations: { account: true },
      order: { slot_index: 'ASC' },
    });

    const frame_id = this.frameSelectionStore.get(room.id);
    const edit_policy = await this.captureStore.getEditPolicy(room.room_code);

    return { ...room, participants, frame_id, edit_policy };
  }

  private async expireLobbyIfNeeded(roomId: string) {
    const expired = await this.roomRepository.manager.transaction(async (manager) => {
      const room = await manager
        .getRepository(Room)
        .createQueryBuilder('room')
        .setLock('pessimistic_write')
        .where('room.id = :roomId', { roomId })
        .getOne();
      if (
        !room ||
        (room.status !== RoomStatus.SETUP && room.status !== RoomStatus.WAITING) ||
        !room.lobby_expires_at ||
        room.lobby_expires_at.getTime() > Date.now()
      ) {
        return false;
      }

      const participantsCount = await manager.getRepository(RoomParticipant).count({
        where: { room_id: roomId },
      });
      if (participantsCount >= room.max_participants) return false;

      await manager.getRepository(Room).update(roomId, { status: RoomStatus.EXPIRED });
      return true;
    });

    if (expired) {
      this.eventEmitter.emit('room.expired', { roomId });
      await this.endRoomVoice(roomId, 'room_expired');
    }
    return expired;
  }

  async setEditPolicy(roomId: string, accountId: string, policy: RoomEditPolicy) {
    if (policy !== 'host_only' && policy !== 'all_participants' && policy !== 'collaborative') {
      throw new BadRequestException('Chế độ chỉnh ảnh không hợp lệ');
    }
    await this.expireLobbyIfNeeded(roomId);
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    if (room.status === RoomStatus.EXPIRED) throw new GoneException('Thời gian chờ phòng đã hết');
    if (room.host_account_id !== accountId) throw new ForbiddenException('Chỉ chủ phòng được đổi quyền chỉnh ảnh');
    if (room.status !== RoomStatus.SETUP && room.status !== RoomStatus.WAITING) {
      throw new BadRequestException('Không thể đổi quyền sau khi buổi chụp bắt đầu');
    }

    const ttlSeconds = Math.max(600, Math.ceil((room.expires_at.getTime() - Date.now()) / 1000));
    await this.captureStore.setEditPolicy(room.room_code, policy, ttlSeconds);
    this.eventEmitter.emit('room.edit_policy_updated', { roomId, policy });
    return { roomId, edit_policy: policy };
  }

  private async assertCanEditRoom(roomId: string, accountId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    const isHost = room.host_account_id === accountId;
    const policy = await this.captureStore.getEditPolicy(room.room_code);
    if (!isHost) {
      const participant = await this.participantRepository.findOne({ where: { room_id: roomId, account_id: accountId } });
      if (!participant || (policy !== 'all_participants' && policy !== 'collaborative')) {
        throw new ForbiddenException('Chỉ chủ phòng được chỉnh ảnh trong phòng này');
      }
    }
    return { room, policy };
  }

  private async getRoomEditMedia(room: Pick<Room, 'id' | 'room_code'>): Promise<RoomMediaIds> {
    const memoryMedia = this.editMediaByRoom.get(room.id) ?? {};
    const storeMedia =
      typeof this.captureStore?.getRoomMedia === 'function'
        ? (await this.captureStore.getRoomMedia(room.room_code)) ?? {}
        : {};
    const merged: RoomMediaIds = {
      ...storeMedia,
      ...memoryMedia,
    };
    if (merged.recordingId || merged.gifId) {
      this.editMediaByRoom.set(room.id, merged);
    }
    return merged;
  }

  private async saveRoomEditMedia(
    room: Pick<Room, 'id' | 'room_code' | 'expires_at'>,
    media: RoomMediaIds,
  ): Promise<RoomMediaIds> {
    const existing = await this.getRoomEditMedia(room);
    const merged: RoomMediaIds = {
      ...existing,
      ...(media.recordingId ? { recordingId: media.recordingId } : {}),
      ...(media.gifId ? { gifId: media.gifId } : {}),
    };
    if (!merged.recordingId && !merged.gifId) return merged;

    this.editMediaByRoom.set(room.id, merged);
    if (typeof this.captureStore?.setRoomMedia === 'function') {
      const ttlSeconds = Math.max(
        600,
        room.expires_at ? Math.ceil((room.expires_at.getTime() - Date.now()) / 1000) : 3600,
      );
      await this.captureStore.setRoomMedia(room.room_code, merged, ttlSeconds);
    }

    if (
      typeof this.sessionResultRepository?.find === 'function' &&
      typeof this.sessionResultRepository?.update === 'function'
    ) {
      const existingResults = await this.sessionResultRepository.find({
        where: { room_id: room.id, session_type: SessionType.GROUP },
      });
      for (const result of existingResults) {
        const patch: Partial<SessionResult> = {};
        if (!result.recording_id && merged.recordingId) patch.recording_id = merged.recordingId;
        if (!result.gif_id && merged.gifId) patch.gif_id = merged.gifId;
        if (Object.keys(patch).length > 0) {
          await this.sessionResultRepository.update(result.id, patch);
        }
      }
    }

    return merged;
  }

  async markParticipantPreparedForEditing(
    roomId: string,
    accountId: string,
    recordingId?: string,
    gifId?: string,
  ) {
    const { room, policy } = await this.assertCanEditRoom(roomId, accountId);
    if (policy !== 'all_participants') {
      throw new ForbiddenException('Chỉ dùng đồng bộ chuẩn bị cho chế độ mỗi thành viên chỉnh ảnh riêng');
    }
    if ((recordingId !== undefined || gifId !== undefined) && room.host_account_id !== accountId) {
      throw new ForbiddenException('Chỉ trưởng phòng được chia sẻ media của buổi chụp');
    }

    const sequence = this.captureSequences.get(roomId);
    const participants = await this.participantRepository.find({
      where: { room_id: roomId },
    });
    if (!participants.some((participant) => participant.account_id === accountId)) {
      throw new ForbiddenException('Bạn không ở trong phòng này');
    }

    if (!sequence?.complete) {
      // Cho phép host bổ sung/backfill media nếu phòng vừa hoàn tất trước khi thông điệp media tới nơi.
      if (
        room.status === RoomStatus.COMPLETED &&
        room.host_account_id === accountId &&
        (recordingId || gifId)
      ) {
        const mergedMedia = await this.saveRoomEditMedia(room, { recordingId, gifId });
        return {
          roomId,
          readyCount: participants.length,
          totalCount: participants.length,
          allReady: participants.length > 0,
          ...mergedMedia,
        };
      }
      throw new BadRequestException('Buổi chụp chưa hoàn tất');
    }

    let currentMedia = await this.getRoomEditMedia(room);
    if (room.host_account_id === accountId && (recordingId || gifId)) {
      currentMedia = await this.saveRoomEditMedia(room, { recordingId, gifId });
    }

    let preparedAccounts = this.editPreparationByRoom.get(roomId);
    if (!preparedAccounts) {
      preparedAccounts = new Set<string>();
      this.editPreparationByRoom.set(roomId, preparedAccounts);
    }
    preparedAccounts.add(accountId);

    const totalCount = participants.length;
    const readyCount = participants.filter((participant) =>
      preparedAccounts.has(participant.account_id),
    ).length;
    return {
      roomId,
      readyCount,
      totalCount,
      allReady: totalCount > 0 && readyCount === totalCount,
      ...currentMedia,
    };
  }

  async selectFrame(roomId: string, frameId: string, actorAccountId?: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    if (actorAccountId && room.host_account_id !== actorAccountId) {
      throw new ForbiddenException('Chỉ chủ phòng được chọn mẫu frame cho phòng chụp nhóm');
    }

    // Kiểm tra đặc quyền gói thuê bao của Chủ phòng: Host có Plus/Pro thì cả phòng LiveKit được mở khóa
    await this.subscriptionsService.assertCanUseFrame(
      room.host_account_id,
      frameId,
      'mở khóa mẫu frame này cho phòng chụp nhóm',
    );

    this.frameSelectionStore.set(roomId, frameId);
    this.eventEmitter.emit('room.frame_selected', { roomId, frameId });
    return { roomId, frameId };
  }

  async join(roomId: string, accountId: string) {
    const joined = await this.roomRepository.manager.transaction(async (manager) => {
      const room = await manager
        .getRepository(Room)
        .createQueryBuilder('room')
        .setLock('pessimistic_write')
        .where('room.id = :roomId', { roomId })
        .getOne();
      if (!room) throw new NotFoundException('Phòng không tồn tại');
      if (room.status === RoomStatus.EXPIRED) {
        return { expired: true as const, emitExpired: false as const };
      }
      if (room.status !== RoomStatus.SETUP && room.status !== RoomStatus.WAITING) {
        throw new BadRequestException('Phòng không thể tham gia lúc này');
      }

      const participantsRepository = manager.getRepository(RoomParticipant);
      const participants = await participantsRepository.find({ where: { room_id: roomId } });
      if (
        room.lobby_expires_at &&
        room.lobby_expires_at.getTime() <= Date.now() &&
        participants.length < room.max_participants
      ) {
        await manager.getRepository(Room).update(roomId, { status: RoomStatus.EXPIRED });
        return { expired: true as const, emitExpired: true as const };
      }

      const existing = await participantsRepository.findOne({
        where: { room_id: roomId, account_id: accountId },
      });
      if (existing) return { expired: false as const, participant: existing, created: false };

      if (participants.length >= room.max_participants) {
        throw new BadRequestException('Phòng đã đầy');
      }

      const occupiedSlots = new Set(participants.map((participant) => participant.slot_index));
      let nextSlot = 0;
      while (occupiedSlots.has(nextSlot)) nextSlot++;

      const participant = await participantsRepository.save({
        room_id: room.id,
        account_id: accountId,
        is_host: false,
        status: ParticipantStatus.JOINED,
        slot_index: nextSlot,
      });
      const participantCount = participants.length + 1;
      const roomUpdates: Partial<Room> = {};
      if (participantCount === 2 && participantCount < room.max_participants && !room.lobby_expires_at) {
        roomUpdates.lobby_expires_at = new Date(Date.now() + room.lobby_timeout_seconds * 1000);
      } else if (participantCount >= room.max_participants && room.lobby_expires_at) {
        roomUpdates.lobby_expires_at = null;
      }
      if (Object.keys(roomUpdates).length > 0) {
        await manager.getRepository(Room).update(roomId, roomUpdates);
      }
      return { expired: false as const, participant, created: true };
    });

    if (joined.expired) {
      if (joined.emitExpired) this.eventEmitter.emit('room.expired', { roomId });
      throw new GoneException('Thời gian chờ phòng đã hết');
    }

    const participant = await this.participantRepository.findOne({
      where: { id: joined.participant.id },
      relations: { account: true },
    });
    if (!participant) throw new NotFoundException('Không tìm thấy thành viên vừa tham gia');
    if (joined.created) this.eventEmitter.emit('room.participant_joined', { roomId, participant });
    return participant;
  }

  async setReady(roomId: string, accountId: string) {
    await this.expireLobbyIfNeeded(roomId);
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    if (room.status === RoomStatus.EXPIRED) throw new GoneException('Thời gian chờ phòng đã hết');

    const participant = await this.participantRepository.findOne({
      where: { room_id: roomId, account_id: accountId },
      relations: { account: true }
    });
    if (!participant) throw new ForbiddenException('Bạn không ở trong phòng này');

    await this.participantRepository.update(participant.id, { status: ParticipantStatus.READY });
    participant.status = ParticipantStatus.READY;

    this.eventEmitter.emit('room.participant_ready', { roomId, participant });
    return participant;
  }

  async leaveLobby(roomId: string, accountId: string) {
    await this.expireLobbyIfNeeded(roomId);
    const leaveResult = await this.roomRepository.manager.transaction(
      async (manager) => {
        const room = await manager
          .getRepository(Room)
          .createQueryBuilder('room')
          .setLock('pessimistic_write')
          .where('room.id = :roomId', { roomId })
          .getOne();
        if (!room) throw new NotFoundException('Phòng không tồn tại');
        if (room.status === RoomStatus.EXPIRED)
          throw new GoneException('Thời gian chờ phòng đã hết');
        if (
          room.status !== RoomStatus.SETUP &&
          room.status !== RoomStatus.WAITING
        ) {
          throw new BadRequestException('Buổi chụp đã bắt đầu');
        }

        const participantsRepository = manager.getRepository(RoomParticipant);
        const participant = await participantsRepository.findOne({
          where: { room_id: roomId, account_id: accountId },
        });
        if (!participant)
          throw new ForbiddenException('Bạn không ở trong phòng này');

        const changed = participant.status === ParticipantStatus.READY;
        if (changed) {
          await participantsRepository.update(participant.id, {
            status: ParticipantStatus.JOINED,
          });
          participant.status = ParticipantStatus.JOINED;
        }
        return { participant, changed };
      },
    );

    const participant = await this.participantRepository.findOne({
      where: { id: leaveResult.participant.id },
      relations: { account: true },
    });
    if (!participant)
      throw new NotFoundException('Không tìm thấy thành viên trong phòng');
    if (leaveResult.changed) {
      this.eventEmitter.emit('room.participant_left', { roomId, participant });
    }
    return participant;
  }

  async assertIsHost(roomId: string, accountId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room || room.host_account_id !== accountId) {
      throw new ForbiddenException('Bạn không phải host của phòng này');
    }
  }

  async openStudio(roomId: string, accountId: string) {
    await this.expireLobbyIfNeeded(roomId);
    await this.roomRepository.manager.transaction(async (manager) => {
      const room = await manager
        .getRepository(Room)
        .createQueryBuilder('room')
        .setLock('pessimistic_write')
        .where('room.id = :roomId', { roomId })
        .getOne();
      if (!room) throw new NotFoundException('Phòng không tồn tại');
      if (room.host_account_id !== accountId) {
        throw new ForbiddenException('Bạn không phải host của phòng này');
      }
      if (room.status === RoomStatus.EXPIRED)
        throw new GoneException('Thời gian chờ phòng đã hết');
      if (
        room.status !== RoomStatus.SETUP &&
        room.status !== RoomStatus.WAITING
      ) {
        throw new BadRequestException('Phòng đã bắt đầu chụp');
      }

      const participants = await manager
        .getRepository(RoomParticipant)
        .find({ where: { room_id: roomId } });
      if (
        participants.length !== room.max_participants ||
        participants.some(
          (participant) => participant.status !== ParticipantStatus.READY,
        )
      ) {
        throw new BadRequestException('Tất cả thành viên cần vào phòng và bật camera trước');
      }

      await manager
        .getRepository(Room)
        .update(roomId, { status: RoomStatus.WAITING });
    });
    this.eventEmitter.emit('room.studio_opened', { roomId });
    return { status: 'studio_opened' };
  }

  async startCountdown(roomId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');

    if (this.captureSequences.has(roomId)) {
      throw new BadRequestException('Buổi chụp này đã bắt đầu');
    }

    const frameId = this.frameSelectionStore.get(roomId);
    if (!frameId) throw new BadRequestException('Phòng chưa chọn frame');
    const frame = await this.frameRepository.findOne({ where: { id: frameId } });
    if (!frame) throw new NotFoundException('Không tìm thấy frame của phòng');

    const totalSlots = frame.layout_config?.slots?.length ?? 0;
    if (totalSlots < room.max_participants || totalSlots % room.max_participants !== 0) {
      throw new BadRequestException('Số ô của frame phải chia hết cho số thành viên');
    }

    await this.roomRepository.manager.transaction(async (manager) => {
      const lockedRoom = await manager
        .getRepository(Room)
        .createQueryBuilder('room')
        .setLock('pessimistic_write')
        .where('room.id = :roomId', { roomId })
        .getOne();
      if (!lockedRoom) throw new NotFoundException('Phòng không tồn tại');
      if (lockedRoom.status === RoomStatus.EXPIRED) {
        throw new GoneException('Thời gian chờ phòng đã hết');
      }
      if (lockedRoom.status !== RoomStatus.SETUP && lockedRoom.status !== RoomStatus.WAITING) {
        throw new BadRequestException('Phòng đã bắt đầu chụp');
      }

      const participants = await manager.getRepository(RoomParticipant).find({ where: { room_id: roomId } });
      if (
        participants.length !== lockedRoom.max_participants ||
        participants.some((participant) => participant.status !== ParticipantStatus.READY)
      ) {
        throw new BadRequestException('Tất cả thành viên cần vào phòng và bật camera trước khi chụp');
      }

      await manager.getRepository(Room).update(roomId, { status: RoomStatus.COUNTDOWN });
    });

    const sequence: CaptureSequence = {
      currentRound: 0,
      totalRounds: totalSlots / room.max_participants,
      totalSlots,
      complete: false,
      capturesByRound: new Map(),
      pendingByRound: new Map(),
      timer: null,
    };
    this.captureSequences.set(roomId, sequence);
    await this.startCaptureRound(room, sequence);

    return { status: 'countdown_started', totalRounds: sequence.totalRounds };
  }

  private async startCaptureRound(room: Room, sequence: CaptureSequence) {
    if (sequence.timer) clearTimeout(sequence.timer);
    await this.roomRepository.update(room.id, { status: RoomStatus.COUNTDOWN });
    const countdownEndsAt = Date.now() + GROUP_COUNTDOWN_SECONDS * 1000;
    this.eventEmitter.emit('room.countdown_started', {
      roomId: room.id,
      countdownSeconds: GROUP_COUNTDOWN_SECONDS,
      countdownEndsAt,
      roundIndex: sequence.currentRound,
      totalRounds: sequence.totalRounds,
    });

    sequence.timer = setTimeout(async () => {
      if (this.captureSequences.get(room.id) !== sequence) return;
      const triggerAt = Date.now() + 500;
      await this.roomRepository.update(room.id, { status: RoomStatus.CAPTURING });
      this.eventEmitter.emit('room.capture_trigger', {
        roomId: room.id,
        triggerAt,
        roundIndex: sequence.currentRound,
        totalRounds: sequence.totalRounds,
      });
    }, GROUP_COUNTDOWN_SECONDS * 1000);
  }

  private async startCaptureBreak(room: Room, sequence: CaptureSequence) {
    if (sequence.timer) clearTimeout(sequence.timer);
    await this.roomRepository.update(room.id, { status: RoomStatus.COUNTDOWN });
    const breakEndsAt = Date.now() + GROUP_ROUND_BREAK_SECONDS * 1000;
    this.eventEmitter.emit('room.break_started', {
      roomId: room.id,
      breakEndsAt,
      roundIndex: sequence.currentRound,
      totalRounds: sequence.totalRounds,
    });

    sequence.timer = setTimeout(async () => {
      if (this.captureSequences.get(room.id) !== sequence) return;
      await this.startCaptureRound(room, sequence);
    }, GROUP_ROUND_BREAK_SECONDS * 1000);
  }

  async submitCapture(roomId: string, accountId: string, roundIndex: number, file: Buffer) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');

    const sequence = this.captureSequences.get(roomId);
    if (!sequence) throw new BadRequestException('Phòng chưa bắt đầu lượt chụp');
    if (!Number.isInteger(roundIndex) || roundIndex < 0 || roundIndex >= sequence.totalRounds) {
      throw new BadRequestException('Lượt chụp không hợp lệ');
    }

    const participant = await this.participantRepository.findOne({
      where: { room_id: roomId, account_id: accountId },
      relations: { account: true },
    });
    if (!participant) throw new ForbiddenException('Bạn không ở trong phòng này');

    const captures = sequence.capturesByRound.get(roundIndex) ?? new Set<string>();
    sequence.capturesByRound.set(roundIndex, captures);
    if (captures.has(accountId)) return { success: true, duplicate: true };
    if (sequence.complete) throw new BadRequestException('Buổi chụp đã hoàn tất');
    if (roundIndex !== sequence.currentRound || room.status !== RoomStatus.CAPTURING) {
      throw new BadRequestException('Lượt chụp hiện tại chưa sẵn sàng');
    }
    const pending = sequence.pendingByRound.get(roundIndex) ?? new Set<string>();
    if (pending.has(accountId)) return { success: true, duplicate: true };

    const outputSlotIndex = roundIndex * room.max_participants + participant.slot_index;
    if (outputSlotIndex >= sequence.totalSlots) throw new BadRequestException('Slot ảnh không hợp lệ');

    const ttlSeconds = Math.max(600, Math.ceil((room.expires_at.getTime() - Date.now()) / 1000));
    pending.add(accountId);
    sequence.pendingByRound.set(roundIndex, pending);
    try {
      await this.captureStore.save(
        room.room_code,
        participant.account.username || 'anonymous',
        outputSlotIndex,
        file,
        ttlSeconds,
      );
    } catch (error) {
      pending.delete(accountId);
      throw error;
    }
    pending.delete(accountId);

    await this.participantRepository.update(participant.id, { status: ParticipantStatus.CAPTURED });
    captures.add(accountId);
    sequence.capturesByRound.set(roundIndex, captures);
    this.eventEmitter.emit('room.participant_captured', {
      roomId,
      slotIndex: outputSlotIndex,
      roundIndex,
      totalRounds: sequence.totalRounds,
    });

    if (captures.size >= room.max_participants) {
      if (sequence.currentRound + 1 < sequence.totalRounds) {
        sequence.currentRound += 1;
        await this.startCaptureBreak(room, sequence);
        return { success: true, nextRound: sequence.currentRound };
      }

      if (sequence.timer) clearTimeout(sequence.timer);
      sequence.complete = true;
      const participants = await this.participantRepository.find({
        where: { room_id: roomId },
        relations: { account: true },
        order: { slot_index: 'ASC' },
      });
      this.eventEmitter.emit('room.all_captured', {
        roomId,
        slots: Array.from({ length: sequence.totalSlots }, (_, slotIndex) => {
          const participant = participants.find((item) => item.slot_index === slotIndex % room.max_participants);
          return { slotIndex, username: participant?.account.username || 'anonymous' };
        }),
      });
    }
    return { success: true };
  }

  async getCaptureBuffer(roomId: string, accountId: string, slotIndex: number): Promise<Buffer> {
    const { room } = await this.assertCanEditRoom(roomId, accountId);

    const participant = await this.participantRepository.findOne({
      where: { room_id: roomId, slot_index: slotIndex % room.max_participants },
      relations: { account: true },
    });

    const buf = participant && (await this.captureStore.get(room.room_code, participant.account.username || 'anonymous', slotIndex));
    if (!buf) throw new GoneException('Ảnh raw đã hết hạn hoặc chưa có, cần chụp lại');

    return buf;
  }

  async startSharedEditing(
    roomId: string,
    accountId: string,
    baseImage: Buffer,
    recordingId?: string,
    gifId?: string,
  ) {
    await this.assertIsHost(roomId, accountId);
    const { policy } = await this.assertCanEditRoom(roomId, accountId);
    if (policy !== 'collaborative') {
      throw new BadRequestException('Phòng không sử dụng chế độ cùng chỉnh sửa');
    }

    const existing = await this.sharedDocumentRepository.findOne({ where: { roomId } });
    if (
      existing &&
      (existing.status !== SharedDocumentStatus.EDITING || existing.seq > 0)
    ) {
      return existing;
    }

    const sequence = this.captureSequences.get(roomId);
    if (!sequence?.complete) throw new BadRequestException('Buổi chụp chưa hoàn tất');
    const frameId = this.frameSelectionStore.get(roomId);
    if (!frameId) throw new BadRequestException('Phòng chưa chọn frame');
    const frame = await this.frameRepository.findOne({ where: { id: frameId } });
    if (!frame?.layout_config || !frame.image_url) {
      throw new BadRequestException('Không tìm thấy frame hợp lệ để chỉnh sửa');
    }
    if (recordingId && !(await this.recordingRepository.findOne({ where: { id: recordingId } }))) {
      throw new BadRequestException('Video hậu trường không tồn tại');
    }
    if (gifId && !(await this.gifRepository.findOne({ where: { id: gifId } }))) {
      throw new BadRequestException('GIF nhóm không tồn tại');
    }
    const baseDimensions = getPngDimensions(baseImage);
    if (!baseDimensions || baseImage.length > 50 * 1024 * 1024 ||
      baseDimensions.width !== frame.layout_config.canvas_width ||
      baseDimensions.height !== frame.layout_config.canvas_height) {
      throw new BadRequestException('Ảnh nền phải là PNG hợp lệ và không vượt quá 50 MB');
    }

    const sharedEditDurationMs = getSharedEditDurationMs();
    const editEndsAt = new Date(Date.now() + sharedEditDurationMs);
    const baseImageUrl = await this.storageService.uploadFile('photos/group/shared-base', baseImage, 'png');
    const document = existing
      ? Object.assign(existing, {
        baseImageUrl,
        frameImageUrl: frame.image_url,
        baseIncludesFrame: false,
        frameId,
        recordingId: recordingId ?? null,
        gifId: gifId ?? null,
        canvasWidth: frame.layout_config.canvas_width,
        canvasHeight: frame.layout_config.canvas_height,
        objects: [],
        seq: 0,
        status: SharedDocumentStatus.EDITING,
        editEndsAt,
        finalImageUrl: null,
      })
      : this.sharedDocumentRepository.create({
        roomId,
        baseImageUrl,
        frameImageUrl: frame.image_url,
        baseIncludesFrame: false,
        frameId,
        recordingId: recordingId ?? null,
        gifId: gifId ?? null,
        canvasWidth: frame.layout_config.canvas_width,
        canvasHeight: frame.layout_config.canvas_height,
        objects: [],
        seq: 0,
        status: SharedDocumentStatus.EDITING,
        editEndsAt,
        finalImageUrl: null,
      });
    const saved = await this.sharedDocumentRepository.save(document);
    this.voiceEndedRooms.delete(roomId);
    this.scheduleSharedEditExpiration(roomId, saved.editEndsAt);
    this.eventEmitter.emit('room.shared_edit_ready', { roomId });
    return saved;
  }

  async getSharedDocument(roomId: string, accountId: string) {
    await this.assertRoomParticipant(roomId, accountId);
    const document = await this.sharedDocumentRepository.findOne({ where: { roomId } });
    if (!document) throw new NotFoundException('Chưa khởi tạo canvas chỉnh ảnh nhóm');
    const now = Date.now();
    const isExpired =
      document.status === SharedDocumentStatus.FINALIZED ||
      now >= document.editEndsAt.getTime();
    if (document.status === SharedDocumentStatus.EDITING && now >= document.editEndsAt.getTime()) {
      await this.endRoomVoice(roomId, 'shared_edit_expired');
    }
    return {
      ...document,
      serverNow: new Date(now).toISOString(),
      isExpired,
    };
  }

  async uploadSharedEditAsset(roomId: string, accountId: string, image: Buffer) {
    await this.assertRoomParticipant(roomId, accountId);
    const document = await this.sharedDocumentRepository.findOne({ where: { roomId } });
    if (!document) throw new NotFoundException('Chưa khởi tạo canvas chỉnh ảnh nhóm');
    if (document.status !== SharedDocumentStatus.EDITING || Date.now() >= document.editEndsAt.getTime()) {
      throw new BadRequestException('Thời gian chỉnh ảnh đã kết thúc');
    }
    const dimensions = getPngDimensions(image);
    if (!dimensions || dimensions.width > 2048 || dimensions.height > 2048) {
      throw new BadRequestException('Icon phải là ảnh PNG hợp lệ, tối đa 2048 x 2048');
    }
    const imageUrl = await this.storageService.uploadFile(
      'photos/group/shared-edit-assets',
      image,
      'png',
    );
    return { imageUrl };
  }

  async applySharedEditOperation(roomId: string, accountId: string, input: unknown) {
    await this.assertRoomParticipant(roomId, accountId);
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');

    const { seq, operation } = await this.sharedDocumentRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(RoomSharedDocument);
      const document = await repository
        .createQueryBuilder('document')
        .setLock('pessimistic_write')
        .where('document.room_id = :roomId', { roomId })
        .getOne();
      if (!document) throw new NotFoundException('Chưa khởi tạo canvas chỉnh ảnh nhóm');
      if (document.status !== SharedDocumentStatus.EDITING || Date.now() >= document.editEndsAt.getTime()) {
        throw new BadRequestException('Thời gian chỉnh ảnh đã kết thúc');
      }

      const objects = [...document.objects];
      if (!input || typeof input !== 'object' || !('type' in input)) {
        throw new BadRequestException('Thao tác chỉnh ảnh không hợp lệ');
      }
      const operation = input as SharedEditOperation;

      if (operation.type === 'add') {
        const draft = operation.object;
        if (!draft || typeof draft.id !== 'string' || draft.id.length > 64 ||
          objects.some((object) => object.id === draft.id)) {
          throw new BadRequestException('Mã đối tượng không hợp lệ hoặc đã tồn tại');
        }
        if (objects.length >= 150 || objects.filter((object) => object.createdBy === accountId).length >= 30) {
          throw new BadRequestException('Đã đạt giới hạn số lượng đối tượng');
        }
        this.validateSharedObject(draft);
        const object = { ...draft, createdBy: accountId } as SharedEditObject;
        objects.push(object);
      } else if (operation.type === 'update') {
        if (!operation.props || typeof operation.props !== 'object') {
          throw new BadRequestException('Thuộc tính cập nhật không hợp lệ');
        }
        const index = objects.findIndex((object) => object.id === operation.id);
        if (index < 0) throw new NotFoundException('Đối tượng chỉnh sửa không tồn tại');
        const current = objects[index];
        const updated = { ...current };
        const allowed = new Set(['x', 'y', 'rotation', 'fontSize', 'flipX', 'value', 'color', 'fontFamily', 'fontWeight']);
        for (const [key, value] of Object.entries(operation.props)) {
          if (!allowed.has(key)) throw new BadRequestException(`Không thể cập nhật thuộc tính ${key}`);
          if (key === 'x' || key === 'y') {
            if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
              throw new BadRequestException('Vị trí đối tượng không hợp lệ');
            }
          } else if (key === 'rotation') {
            if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 360) {
              throw new BadRequestException('Góc xoay không hợp lệ');
            }
          } else if (key === 'fontSize') {
            if (typeof value !== 'number' || !Number.isFinite(value) || value < 16 || value > 400) {
              throw new BadRequestException('Kích thước đối tượng không hợp lệ');
            }
          } else if (key === 'flipX') {
            if (typeof value !== 'boolean') {
              throw new BadRequestException('Trạng thái lật đối tượng không hợp lệ');
            }
          } else if (key === 'value') {
            if (typeof value !== 'string' || value.length > 60 ||
              current.type === 'image' ||
              (current.type === 'sticker' && !SHARED_STICKERS.has(value))) {
              throw new BadRequestException('Nội dung đối tượng không hợp lệ');
            }
          } else if (key === 'color') {
            if (current.type !== 'text' || typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) {
              throw new BadRequestException('Màu chữ không hợp lệ');
            }
          } else if (key === 'fontFamily') {
            if (current.type !== 'text' || typeof value !== 'string' || value.length > 80 || !/^[A-Za-z0-9][A-Za-z0-9 .-]*$/.test(value)) {
              throw new BadRequestException('Kiểu chữ không hợp lệ');
            }
          } else if (key === 'fontWeight') {
            if (current.type !== 'text' || ![400, 500, 600, 700, 800].includes(value as number)) {
              throw new BadRequestException('Độ đậm chữ không hợp lệ');
            }
          }
          if (key === 'x' || key === 'y') {
            updated[key] = value as number;
          } else if (key === 'rotation' || key === 'fontSize') {
            updated[key] = value as number;
          } else if (key === 'flipX') {
            updated.flipX = value as boolean;
          } else if (key === 'value') {
            updated.value = value as string;
          } else if (key === 'color' && updated.type === 'text') {
            updated.color = value as string;
          } else if (key === 'fontFamily' && updated.type === 'text') {
            updated.fontFamily = value as string;
          } else if (key === 'fontWeight' && updated.type === 'text') {
            updated.fontWeight = value as number;
          }
        }
        objects[index] = updated;
      } else if (operation.type === 'remove') {
        const index = objects.findIndex((object) => object.id === operation.id);
        if (index < 0) throw new NotFoundException('Đối tượng cần xóa không tồn tại');
        if (objects[index].createdBy !== accountId && room.host_account_id !== accountId) {
          throw new ForbiddenException('Chỉ người tạo hoặc trưởng phòng được xóa đối tượng này');
        }
        objects.splice(index, 1);
      } else {
        throw new BadRequestException('Loại thao tác chỉnh ảnh không hợp lệ');
      }

      document.objects = objects;
      document.seq += 1;
      await repository.save(document);
      return { seq: document.seq, operation };
    });

    const applied = { roomId, by: accountId, seq, operation };
    this.eventEmitter.emit('room.shared_edit_op', applied);
    return applied;
  }

  async finalizeSharedEditing(roomId: string, accountId: string, file: Buffer, seq: number) {
    await this.assertRoomParticipant(roomId, accountId);
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    if (await this.captureStore.getEditPolicy(room.room_code) !== 'collaborative') {
      throw new BadRequestException('Phòng không sử dụng chế độ cùng chỉnh sửa');
    }

    if (!file.length || file.length > 50 * 1024 * 1024 || !getPngDimensions(file)) {
      throw new BadRequestException('Ảnh kết quả phải là PNG hợp lệ và không vượt quá 50 MB');
    }

    const savedResult = await this.sharedDocumentRepository.manager.transaction(async (manager) => {
      const documentRepository = manager.getRepository(RoomSharedDocument);
      const document = await documentRepository
        .createQueryBuilder('document')
        .setLock('pessimistic_write')
        .where('document.room_id = :roomId', { roomId })
        .getOne();
      if (!document) throw new NotFoundException('Chưa khởi tạo canvas chỉnh ảnh nhóm');

      const sessionResults = manager.getRepository(SessionResult);
      const existingResult = await sessionResults.findOne({
        where: { room_id: roomId, account_id: room.host_account_id, session_type: SessionType.GROUP },
        relations: { photo: true },
      });
      if (existingResult?.photo?.processed_file_url) {
        return { photo: existingResult.photo, sessionResult: existingResult };
      }
      if (document.status !== SharedDocumentStatus.EDITING) {
        throw new BadRequestException('Ảnh nhóm đã được chốt');
      }
      if (document.seq !== seq) {
        throw new ConflictException('Canvas đã thay đổi; hãy đồng bộ lại trước khi chốt ảnh');
      }
      const finalDimensions = getPngDimensions(file);
      if (!finalDimensions || finalDimensions.width !== document.canvasWidth ||
        finalDimensions.height !== document.canvasHeight) {
        throw new BadRequestException('Kích thước ảnh kết quả không khớp với canvas');
      }
      if (accountId !== room.host_account_id && Date.now() < document.editEndsAt.getTime()) {
        throw new ForbiddenException('Chỉ trưởng phòng được chốt ảnh trước khi hết giờ');
      }

      const processedUrl = await this.storageService.uploadFile('photos/group/shared', file, 'png');
      const photo = await manager.getRepository(Photo).save({
        account_id: room.host_account_id,
        frame_id: document.frameId,
        media_type: MediaType.PHOTO,
        original_file_url: document.baseImageUrl,
        processed_file_url: processedUrl,
        status: PhotoStatus.COMPLETED,
        share_token: randomUUID(),
        width: document.canvasWidth,
        height: document.canvasHeight,
        file_size_bytes: file.length,
      });
      const sessionResult = await sessionResults.save({
        account_id: room.host_account_id,
        session_type: SessionType.GROUP,
        room_id: roomId,
        photo_id: photo.id,
        recording_id: document.recordingId ?? undefined,
        gif_id: document.gifId ?? undefined,
        status: SessionResultStatus.READY,
      });

      document.status = SharedDocumentStatus.FINALIZED;
      document.finalImageUrl = processedUrl;
      await documentRepository.save(document);
      await manager.getRepository(Room).update(roomId, {
        status: RoomStatus.COMPLETED,
        completed_at: new Date(),
      });
      return { photo, sessionResult };
    });

    const participants = await this.participantRepository.find({ where: { room_id: roomId } });
    for (const participant of participants) {
      await this.customersService.ensurePhotoSession(participant.account_id, {
        sessionType: 'group',
        imageUrl: savedResult.photo.processed_file_url!,
      }, roomId);
    }
    await this.endRoomVoice(roomId, 'shared_edit_finalized');
    this.eventEmitter.emit('room.composed_ready', {
      roomId,
      photo: savedResult.photo,
      sessionResult: savedResult.sessionResult,
    });

    const expireDate = new Date();
    expireDate.setDate(expireDate.getDate() + 7);
    this.eventEmitter.emit('room.all_media_ready', {
      roomId,
      roomCode: room.room_code,
      photoCount: 1,
      hasVideo: !!savedResult.sessionResult.recording_id,
      hasGif: !!savedResult.sessionResult.gif_id,
      expiresAt: expireDate,
    });

    return savedResult;
  }

  private async assertRoomParticipant(roomId: string, accountId: string) {
    const participant = await this.participantRepository.findOne({
      where: { room_id: roomId, account_id: accountId },
    });
    if (!participant) throw new ForbiddenException('Bạn không ở trong phòng này');
    return participant;
  }

  private validateSharedObject(object: SharedEditDraft) {
    if (!object || (object.type !== 'sticker' && object.type !== 'text' && object.type !== 'image')) {
      throw new BadRequestException('Loại đối tượng không hợp lệ');
    }
    if (typeof object.id !== 'string' || typeof object.value !== 'string' ||
      object.value.length > (object.type === 'image' ? 1000 : 60) ||
      !Number.isFinite(object.x) || object.x < 0 || object.x > 1 ||
      !Number.isFinite(object.y) || object.y < 0 || object.y > 1 ||
      !Number.isFinite(object.fontSize) || object.fontSize < 16 || object.fontSize > 400 ||
      !Number.isFinite(object.rotation) || Math.abs(object.rotation) > 360 ||
      (object.flipX !== undefined && typeof object.flipX !== 'boolean')) {
      throw new BadRequestException('Dữ liệu đối tượng không hợp lệ');
    }
    if (object.type === 'sticker' && !SHARED_STICKERS.has(object.value)) {
      throw new BadRequestException('Sticker không nằm trong danh mục cho phép');
    }
    if (object.type === 'text') {
      if (typeof object.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(object.color)) {
        throw new BadRequestException('Màu chữ không hợp lệ');
      }
      const fontFamily = object.fontFamily ?? 'Arial';
      if (typeof fontFamily !== 'string' || fontFamily.length > 80 || !/^[A-Za-z0-9][A-Za-z0-9 .-]*$/.test(fontFamily)) {
        throw new BadRequestException('Kiểu chữ không hợp lệ');
      }
      const fontWeight = object.fontWeight ?? 700;
      if (![400, 500, 600, 700, 800].includes(fontWeight)) {
        throw new BadRequestException('Độ đậm chữ không hợp lệ');
      }
      if (!SHARED_TEXT_FONTS.has(fontFamily) && !/^\w[\w .-]*$/.test(fontFamily)) {
        throw new BadRequestException('Kiểu chữ không hợp lệ');
      }
    }
    if (object.type === 'image' &&
      (!this.storageService.isPublicUrlInFolder(object.value, 'photos/group/shared-edit-assets'))) {
      throw new BadRequestException('Icon không hợp lệ');
    }
  }

  async createParticipantResult(
    roomId: string,
    accountId: string,
    original: Buffer,
    processed: Buffer,
    recordingId?: string,
    gifId?: string,
  ) {
    const { room, policy } = await this.assertCanEditRoom(roomId, accountId);
    if (policy !== 'all_participants') throw new ForbiddenException('Chỉ chủ phòng được lưu ảnh đã chỉnh');
    const sequence = this.captureSequences.get(roomId);
    if (!sequence?.complete) throw new BadRequestException('Buổi chụp chưa hoàn tất');

    const roomMedia = await this.getRoomEditMedia(room);
    const effectiveRecordingId = recordingId || roomMedia.recordingId;
    const effectiveGifId = gifId || roomMedia.gifId;
    if (
      room.host_account_id === accountId &&
      ((effectiveRecordingId && effectiveRecordingId !== roomMedia.recordingId) ||
        (effectiveGifId && effectiveGifId !== roomMedia.gifId))
    ) {
      await this.saveRoomEditMedia(room, {
        recordingId: effectiveRecordingId,
        gifId: effectiveGifId,
      });
    }

    const existing = await this.sessionResultRepository.findOne({ where: { room_id: roomId, account_id: accountId } });
    if (existing) {
      const mediaPatch: Partial<SessionResult> = {};
      if (!existing.recording_id && effectiveRecordingId) mediaPatch.recording_id = effectiveRecordingId;
      if (!existing.gif_id && effectiveGifId) mediaPatch.gif_id = effectiveGifId;
      if (Object.keys(mediaPatch).length > 0 && typeof this.sessionResultRepository.update === 'function') {
        await this.sessionResultRepository.update(existing.id, mediaPatch);
        Object.assign(existing, mediaPatch);
      }
      const existingPhoto = await this.photoRepository.findOne({ where: { id: existing.photo_id } });
      if (existingPhoto?.processed_file_url) {
        await this.customersService.ensurePhotoSession(accountId, {
          sessionType: 'group',
          imageUrl: existingPhoto.processed_file_url,
        }, roomId);
      }
      return existing;
    }

    const frameId = this.frameSelectionStore.get(roomId);
    if (!frameId) throw new BadRequestException('Phòng chưa chọn frame');
    const [originalUrl, processedUrl] = await Promise.all([
      this.storageService.uploadFile('photos/group', original, 'png'),
      this.storageService.uploadFile('photos/group', processed, 'png'),
    ]);
    const photo = await this.photoRepository.save({
      account_id: accountId,
      frame_id: frameId,
      media_type: MediaType.PHOTO,
      original_file_url: originalUrl,
      processed_file_url: processedUrl,
      status: PhotoStatus.COMPLETED,
      share_token: randomUUID(),
    });
    const sessionResult = await this.sessionResultRepository.save({
      account_id: accountId,
      session_type: SessionType.GROUP,
      room_id: roomId,
      photo_id: photo.id,
      recording_id: effectiveRecordingId,
      gif_id: effectiveGifId,
      status: SessionResultStatus.READY,
    });
    await this.customersService.ensurePhotoSession(accountId, {
      sessionType: 'group',
      imageUrl: processedUrl,
    }, roomId);

    const resultCount = await this.sessionResultRepository.count({ where: { room_id: roomId, session_type: SessionType.GROUP } });
    if (resultCount >= room.max_participants) {
      await this.roomRepository.update(roomId, { status: RoomStatus.COMPLETED, completed_at: new Date() });
      if (frameId) {
        try {
          await this.frameRepository.increment({ id: frameId }, 'usage_count', 1);
        } catch { }
      }
      this.frameSelectionStore.clear(roomId);
      const participants = await this.participantRepository.find({
        where: { room_id: roomId },
        relations: { account: true },
      });
      const captureKeys = (sequence.totalSlots ? Array.from({ length: sequence.totalSlots }) : []).map((_, slotIndex) => {
        const participant = participants.find((item) => item.slot_index === slotIndex % room.max_participants);
        return participant
          ? this.captureStore.key(room.room_code, participant.account.username || 'anonymous', slotIndex)
          : '';
      }).filter(Boolean);
      await this.captureStore.deleteMany(captureKeys);
      this.captureSequences.delete(roomId);
      this.editPreparationByRoom.delete(roomId);
      this.editMediaByRoom.delete(roomId);

      const allResults = await this.sessionResultRepository.find({
        where: { room_id: roomId, session_type: SessionType.GROUP },
        relations: { recording: true, gif: true },
      });
      const expireDate = new Date();
      expireDate.setDate(expireDate.getDate() + 7);
      const hasVideo = allResults.some((r) => !!r.recording_id || !!r.recording);
      const hasGif = allResults.some((r) => !!r.gif_id || !!r.gif);

      await this.endRoomVoice(roomId, 'room_completed');
      this.eventEmitter.emit('room.all_media_ready', {
        roomId,
        roomCode: room.room_code,
        photoCount: allResults.length,
        hasVideo,
        hasGif,
        expiresAt: expireDate,
      });
    }

    return sessionResult;
  }

  async finalizeRoomPhoto(roomId: string, accountId: string, original: Buffer, processed: Buffer, recordingId?: string, gifId?: string) {
    const { policy } = await this.assertCanEditRoom(roomId, accountId);
    if (policy === 'collaborative') {
      throw new BadRequestException('Hãy hoàn tất canvas chỉnh sửa chung để lưu ảnh nhóm');
    }
    if (policy === 'all_participants') {
      return this.createParticipantResult(roomId, accountId, original, processed, recordingId, gifId);
    }
    await this.assertIsHost(roomId, accountId);

    const existing = await this.sessionResultRepository.findOne({ where: { room_id: roomId } });
    if (existing) {
      const photo = await this.photoRepository.findOne({ where: { id: existing.photo_id } });
      if (photo?.processed_file_url) {
        await this.customersService.ensurePhotoSession(existing.account_id, {
          sessionType: 'group',
          imageUrl: photo.processed_file_url,
        });
      }
      return { photo, sessionResult: existing };
    }

    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    const frameId = this.frameSelectionStore.get(roomId);
    if (!frameId) throw new BadRequestException('Phòng chưa chọn frame');

    const participants = await this.participantRepository.find({
      where: { room_id: roomId, status: ParticipantStatus.CAPTURED },
      relations: { account: true },
    });

    if (participants.length < room.max_participants) {
      throw new BadRequestException('Chưa đủ ảnh từ các slot');
    }

    const [originalUrl, processedUrl] = await Promise.all([
      this.storageService.uploadFile('photos/group', original, 'png'),
      this.storageService.uploadFile('photos/group', processed, 'png'),
    ]);

    const photo = await this.photoRepository.save({
      account_id: room.host_account_id,
      frame_id: frameId,
      media_type: MediaType.PHOTO,
      original_file_url: originalUrl,
      processed_file_url: processedUrl,
      status: PhotoStatus.COMPLETED,
      share_token: randomUUID(),
    });

    const sessionResult = await this.sessionResultRepository.save({
      account_id: room.host_account_id,
      session_type: SessionType.GROUP,
      room_id: room.id,
      photo_id: photo.id,
      recording_id: recordingId,
      gif_id: gifId,
      status: SessionResultStatus.READY,
    });
    await this.customersService.ensurePhotoSession(room.host_account_id, {
      sessionType: 'group',
      imageUrl: processedUrl,
    });

    await this.roomRepository.update(roomId, {
      status: RoomStatus.COMPLETED,
      completed_at: new Date(),
    });
    if (frameId) {
      try {
        await this.frameRepository.increment({ id: frameId }, 'usage_count', 1);
      } catch { }
    }
    this.frameSelectionStore.clear(roomId);
    const sequence = this.captureSequences.get(roomId);
    if (sequence?.timer) clearTimeout(sequence.timer);
    this.captureSequences.delete(roomId);
    this.editPreparationByRoom.delete(roomId);
    this.editMediaByRoom.delete(roomId);

    const selectedFrame = await this.frameRepository.findOne({ where: { id: frameId } });
    const captureKeys = (selectedFrame?.layout_config.slots ?? []).map((_, slotIndex) => {
      const participant = participants.find((item) => item.slot_index === slotIndex % room.max_participants);
      return participant
        ? this.captureStore.key(room.room_code, participant.account.username || 'anonymous', slotIndex)
        : '';
    }).filter(Boolean);
    await this.captureStore.deleteMany(captureKeys);

    await this.endRoomVoice(roomId, 'room_completed');
    this.eventEmitter.emit('room.composed_ready', { roomId, photo, sessionResult });

    const expireDate = new Date();
    expireDate.setDate(expireDate.getDate() + 7);
    this.eventEmitter.emit('room.all_media_ready', {
      roomId,
      roomCode: room.room_code,
      photoCount: 1,
      hasVideo: !!recordingId,
      hasGif: !!gifId,
      expiresAt: expireDate,
    });

    return { photo, sessionResult };
  }

  async getResult(roomId: string, accountId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');
    const policy = await this.captureStore.getEditPolicy(room.room_code);
    if (policy === 'collaborative') await this.assertRoomParticipant(roomId, accountId);
    const resultOwnerId = policy === 'all_participants' ? accountId : room.host_account_id;
    const sessionResult = await this.sessionResultRepository.findOne({
      where: { room_id: roomId, account_id: resultOwnerId, session_type: SessionType.GROUP },
      relations: { photo: true, recording: true, gif: true }
    });
    if (!sessionResult) throw new NotFoundException('Chưa có kết quả');
    let recording: Recording | null | undefined = sessionResult.recording;
    let gif: Gif | null | undefined = sessionResult.gif;
    if (policy === 'all_participants' && (!recording || !gif)) {
      if (resultOwnerId !== room.host_account_id) {
        const hostResult = await this.sessionResultRepository.findOne({
          where: { room_id: roomId, account_id: room.host_account_id, session_type: SessionType.GROUP },
          relations: { recording: true, gif: true },
        });
        recording ??= hostResult?.recording ?? null;
        gif ??= hostResult?.gif ?? null;
      }
      if ((!recording || !gif) && typeof this.sessionResultRepository.find === 'function') {
        const roomResults = await this.sessionResultRepository.find({
          where: { room_id: roomId, session_type: SessionType.GROUP },
          relations: { recording: true, gif: true },
        });
        recording ??= roomResults.find((item) => item.recording?.file_url)?.recording ?? null;
        gif ??= roomResults.find((item) => item.gif?.image_url)?.gif ?? null;
      }
      if (!recording || !gif) {
        const roomMedia = await this.getRoomEditMedia(room);
        if (!recording && roomMedia.recordingId && typeof this.recordingRepository?.findOne === 'function') {
          recording = await this.recordingRepository.findOne({ where: { id: roomMedia.recordingId } });
        }
        if (!gif && roomMedia.gifId && typeof this.gifRepository?.findOne === 'function') {
          gif = await this.gifRepository.findOne({ where: { id: roomMedia.gifId } });
        }
      }
    }
    return {
      photo: sessionResult.photo,
      recording,
      gif,
      sessionResult
    };
  }

  async getResults(roomId: string, accountId: string) {
    const room = await this.roomRepository.findOne({ where: { id: roomId } });
    if (!room) throw new NotFoundException('Phòng không tồn tại');

    const participant = await this.participantRepository.findOne({
      where: { room_id: roomId, account_id: accountId },
    });
    if (!participant) throw new ForbiddenException('Bạn không ở trong phòng này');

    const results = await this.sessionResultRepository.find({
      where: { room_id: roomId, session_type: SessionType.GROUP },
      relations: { photo: true, account: true },
      order: { created_at: 'ASC' },
    });

    return {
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

  /**
   * Lấy toàn bộ album trọn gói của phòng (chỉ dành cho người tham gia trong phòng)
   * Kiểm tra thời hạn 7 ngày
   */
  async getRoomAlbum(roomCode: string, accountId: string) {
    const room = await this.roomRepository.findOne({ where: { room_code: roomCode } });
    if (!room) throw new NotFoundException('Phòng chụp không tồn tại');

    // Chỉ cho phép người tham gia trong phòng truy cập
    const participant = await this.participantRepository.findOne({
      where: { room_id: room.id, account_id: accountId },
    });
    if (!participant) {
      throw new ForbiddenException('Bạn không phải là thành viên của phòng chụp này, không có quyền truy cập album!');
    }

    const completedAt = room.completed_at || room.created_at;
    const expiresAt = new Date(completedAt.getTime() + 7 * 24 * 60 * 60 * 1000);
    const isExpired = Date.now() > expiresAt.getTime();

    if (isExpired) {
      throw new GoneException('Thư mục lưu trữ đã hết hạn 7 ngày và đã tự động xóa để bảo mật.');
    }

    const sessionResults = await this.sessionResultRepository.find({
      where: { room_id: room.id, session_type: SessionType.GROUP },
      relations: { photo: true, recording: true, gif: true, account: true },
      order: { created_at: 'ASC' },
    });

    const photos = sessionResults
      .filter((sr) => sr.photo?.processed_file_url)
      .map((sr) => ({
        id: sr.photo.id,
        url: sr.photo.processed_file_url!,
        originalUrl: sr.photo.original_file_url,
        ownerName: sr.account?.username || 'Thành viên',
        ownerId: sr.account_id,
        createdAt: sr.photo.created_at,
      }));

    // Video hậu trường và GIF
    const recording = sessionResults.find((sr) => sr.recording?.file_url)?.recording || null;
    const gif = sessionResults.find((sr) => sr.gif?.image_url)?.gif || null;

    return {
      room: {
        id: room.id,
        roomCode: room.room_code,
        name: room.name,
        hostAccountId: room.host_account_id,
        completedAt,
        expiresAt,
        editPolicy: await this.captureStore.getEditPolicy(room.room_code),
      },
      photos,
      recording: recording ? { id: recording.id, url: recording.file_url, duration: recording.duration_seconds } : null,
      gif: gif ? { id: gif.id, url: gif.image_url } : null,
    };
  }

  /**
   * Cron job dọn dẹp các phòng và file R2 đã hoàn tất quá 7 ngày (chạy mỗi ngày lúc 3:00 AM)
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async cleanupExpiredRoomMedia() {
    const logger = new Logger('CleanupExpiredRoomMediaCron');
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const expiredRooms = await this.roomRepository.find({
      where: [
        { status: RoomStatus.COMPLETED, completed_at: LessThan(sevenDaysAgo) },
        { status: RoomStatus.POST_PRODUCTION, completed_at: LessThan(sevenDaysAgo) },
      ],
    });

    if (!expiredRooms.length) return;
    logger.log(`Tìm thấy ${expiredRooms.length} phòng đã quá hạn 7 ngày, tiến hành dọn dẹp file R2...`);

    for (const room of expiredRooms) {
      try {
        const results = await this.sessionResultRepository.find({
          where: { room_id: room.id },
          relations: { photo: true, recording: true, gif: true },
        });

        for (const res of results) {
          if (res.photo?.processed_file_url) {
            await this.storageService.deleteFile(res.photo.processed_file_url).catch(() => { });
          }
          if (res.photo?.original_file_url) {
            await this.storageService.deleteFile(res.photo.original_file_url).catch(() => { });
          }
          if (res.recording?.file_url) {
            await this.storageService.deleteFile(res.recording.file_url).catch(() => { });
          }
          if (res.gif?.image_url) {
            await this.storageService.deleteFile(res.gif.image_url).catch(() => { });
          }
        }

        await this.roomRepository.update(room.id, { status: RoomStatus.EXPIRED });
        logger.log(`Đã dọn dẹp file phòng #${room.room_code} (Room ID: ${room.id})`);
      } catch (err: any) {
        logger.error(`Lỗi khi dọn dẹp phòng ${room.id}: ${err.message}`);
      }
    }
  }
}
