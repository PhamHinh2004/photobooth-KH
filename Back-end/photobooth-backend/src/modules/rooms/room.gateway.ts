import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { OnEvent } from '@nestjs/event-emitter';
import { BadRequestException, ForbiddenException, HttpException } from '@nestjs/common';
import { RoomsService } from './rooms.service';

type RoomSocketData = { user?: { sub?: unknown } };

@WebSocketGateway({ namespace: '/rooms', cors: { origin: '*' } })
export class RoomGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server: Server;
  private readonly sharedLocks = new Map<
    string,
    Map<string, { accountId: string; socketId: string; timeout: ReturnType<typeof setTimeout> }>
  >();

  constructor(
    private readonly jwtService: JwtService,
    private readonly roomsService: RoomsService,
  ) { }

  handleConnection(client: Socket) {
    const token = client.handshake.auth?.token;
    try {
      if (token) {
        (client.data as RoomSocketData).user = this.jwtService.verify<{ sub?: unknown }>(token);
      }
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    for (const [roomId, locks] of this.sharedLocks) {
      let changed = false;
      for (const [objectId, lock] of locks) {
        if (lock.socketId === client.id) {
          clearTimeout(lock.timeout);
          locks.delete(objectId);
          changed = true;
        }
      }
      if (changed) {
        this.server.to(`shared:${roomId}`).emit('shared:locks', this.serializeLocks(locks));
      }
      if (!locks.size) this.sharedLocks.delete(roomId);
    }
  }

  @SubscribeMessage('room:time_sync')
  handleTimeSync() {
    return { serverTime: Date.now() };
  }

  @SubscribeMessage('room:join')
  handleJoinRoom(@MessageBody() roomId: string, @ConnectedSocket() client: Socket) {
    client.join(`room:${roomId}`);
  }

  @SubscribeMessage('room:editing_prepared')
  async handleEditingPrepared(
    @MessageBody() body: { roomId: string; recordingId?: string; gifId?: string },
    @ConnectedSocket() client: Socket,
  ) {
    const accountId = this.requireAccountId(client);
    if (!body || typeof body.roomId !== 'string' || !body.roomId) {
      throw new BadRequestException('Mã phòng không hợp lệ');
    }
    if (
      (body.recordingId !== undefined && typeof body.recordingId !== 'string') ||
      (body.gifId !== undefined && typeof body.gifId !== 'string')
    ) {
      throw new BadRequestException('Media của buổi chụp không hợp lệ');
    }

    try {
      const progress = await this.roomsService.markParticipantPreparedForEditing(
        body.roomId,
        accountId,
        body.recordingId,
        body.gifId,
      );
      this.server
        .to(`room:${body.roomId}`)
        .emit('room:editing_progress', progress);
      if (progress.allReady) {
        this.server
          .to(`room:${body.roomId}`)
          .emit('room:editing_ready', {
            roomId: body.roomId,
            recordingId: progress.recordingId,
            gifId: progress.gifId,
          });
      }
      return progress;
    } catch (error) {
      if (error instanceof HttpException) {
        const response = error.getResponse();
        const detail = typeof response === 'string'
          ? response
          : typeof response === 'object' &&
              response !== null &&
              'message' in response
            ? response.message
            : error.message;
        return {
          message: Array.isArray(detail) ? detail.join(', ') : detail,
        };
      }
      throw error;
    }
  }

  @SubscribeMessage('shared:join')
  async handleJoinSharedEdit(
    @MessageBody() roomId: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (typeof roomId !== 'string' || !roomId) throw new BadRequestException('Mã phòng không hợp lệ');
    const accountId = this.requireAccountId(client);
    const document = await this.roomsService.getSharedDocument(roomId, accountId);
    await client.join(`shared:${roomId}`);
    return { document, locks: this.serializeLocks(this.sharedLocks.get(roomId) ?? new Map()) };
  }

  @SubscribeMessage('shared:op')
  async handleSharedEditOperation(
    @MessageBody() body: { roomId: string; operation: unknown },
    @ConnectedSocket() client: Socket,
  ) {
    const accountId = this.requireAccountId(client);
    if (!body || typeof body.roomId !== 'string') throw new BadRequestException('Thao tác canvas không hợp lệ');
    const operation = body?.operation as { type?: string; id?: string } | undefined;
    if (operation?.type === 'update' && operation.id) {
      const lock = this.sharedLocks.get(body.roomId)?.get(operation.id);
      if (lock && lock.accountId !== accountId) {
        throw new ForbiddenException('Một thành viên khác đang chỉnh đối tượng này');
      }
    }
    try {
      return await this.roomsService.applySharedEditOperation(body.roomId, accountId, body.operation);
    } catch (error) {
      if (error instanceof HttpException) {
        const response = error.getResponse();
        const detail = typeof response === 'string'
          ? response
          : typeof response === 'object' && response !== null && 'message' in response
            ? response.message
            : error.message;
        return { message: Array.isArray(detail) ? detail.join(', ') : detail };
      }
      throw error;
    }
  }

  @SubscribeMessage('shared:lock')
  async handleSharedEditLock(
    @MessageBody() body: { roomId: string; objectId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const accountId = this.requireAccountId(client);
    if (!body || typeof body.roomId !== 'string' || typeof body.objectId !== 'string') {
      throw new BadRequestException('Khóa đối tượng không hợp lệ');
    }
    await this.roomsService.getSharedDocument(body.roomId, accountId);
    if (!client.rooms.has(`shared:${body.roomId}`)) {
      throw new ForbiddenException('Hãy tham gia canvas chỉnh ảnh trước');
    }

    let locks = this.sharedLocks.get(body.roomId);
    if (!locks) {
      locks = new Map();
      this.sharedLocks.set(body.roomId, locks);
    }
    const current = locks.get(body.objectId);
    if (current && current.socketId !== client.id) return { acquired: false, locks: this.serializeLocks(locks) };
    if (current) clearTimeout(current.timeout);
    const lock = {
      accountId,
      socketId: client.id,
      timeout: setTimeout(() => this.expireSharedLock(body.roomId, body.objectId, client.id), 8000),
    };
    locks.set(body.objectId, lock);
    this.server.to(`shared:${body.roomId}`).emit('shared:locks', this.serializeLocks(locks));
    return { acquired: true };
  }

  @SubscribeMessage('shared:move')
  handleSharedEditMove(
    @MessageBody() body: { roomId: string; objectId: string; x: number; y: number },
    @ConnectedSocket() client: Socket,
  ) {
    const accountId = this.requireAccountId(client);
    if (!body || typeof body.roomId !== 'string' || typeof body.objectId !== 'string') {
      throw new BadRequestException('Vị trí đối tượng không hợp lệ');
    }
    const lock = this.sharedLocks.get(body.roomId)?.get(body.objectId);
    if (!lock || lock.socketId !== client.id || !Number.isFinite(body.x) || !Number.isFinite(body.y) ||
        body.x < 0 || body.x > 1 || body.y < 0 || body.y > 1) {
      return { moved: false };
    }
    clearTimeout(lock.timeout);
    lock.timeout = setTimeout(() => this.expireSharedLock(body.roomId, body.objectId, client.id), 8000);
    client.to(`shared:${body.roomId}`).volatile.emit('shared:move', {
      by: accountId,
      objectId: body.objectId,
      x: body.x,
      y: body.y,
    });
    return { moved: true };
  }

  @SubscribeMessage('shared:release')
  handleSharedEditRelease(
    @MessageBody() body: { roomId: string; objectId: string },
    @ConnectedSocket() client: Socket,
  ) {
    if (!body || typeof body.roomId !== 'string' || typeof body.objectId !== 'string') {
      throw new BadRequestException('Khóa đối tượng không hợp lệ');
    }
    const locks = this.sharedLocks.get(body.roomId);
    if (locks?.get(body.objectId)?.socketId === client.id) {
      clearTimeout(locks.get(body.objectId)!.timeout);
      locks.delete(body.objectId);
      this.server.to(`shared:${body.roomId}`).emit('shared:locks', this.serializeLocks(locks));
      if (!locks.size) this.sharedLocks.delete(body.roomId);
    }
    return { released: true };
  }

  @OnEvent('room.frame_selected')
  onFrameSelected(payload: { roomId: string; frameId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('room:frame_selected', payload);
  }

  @OnEvent('room.participant_joined')
  onParticipantJoined(payload: { roomId: string; participant: any }) {
    this.server.to(`room:${payload.roomId}`).emit('room:participant_joined', payload.participant);
  }

  @OnEvent('room.participant_left')
  onParticipantLeft(payload: { roomId: string; participant: any }) {
    this.server.to(`room:${payload.roomId}`).emit('room:participant_left', payload.participant);
  }

  @OnEvent('room.expired')
  onRoomExpired(payload: { roomId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('room:expired', payload);
  }

  @OnEvent('room.studio_opened')
  onStudioOpened(payload: { roomId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('room:studio_opened', payload);
  }

  @OnEvent('room.edit_policy_updated')
  onEditPolicyUpdated(payload: { roomId: string; policy: 'host_only' | 'all_participants' | 'collaborative' }) {
    this.server.to(`room:${payload.roomId}`).emit('room:edit_policy_updated', payload);
  }

  @OnEvent('room.countdown_started')
  onCountdownStarted(payload: { roomId: string; countdownSeconds: number; countdownEndsAt: number; roundIndex: number; totalRounds: number }) {
    this.server.to(`room:${payload.roomId}`).emit('room:countdown_started', payload);
  }

  @OnEvent('room.break_started')
  onBreakStarted(payload: { roomId: string; breakEndsAt: number; roundIndex: number; totalRounds: number }) {
    this.server.to(`room:${payload.roomId}`).emit('room:break_started', payload);
  }

  @OnEvent('room.capture_trigger')
  onCaptureTrigger(payload: { roomId: string; triggerAt: number; roundIndex: number; totalRounds: number }) {
    this.server.to(`room:${payload.roomId}`).emit('room:capture_trigger', payload);
  }

  @OnEvent('room.participant_captured')
  onParticipantCaptured(payload: { roomId: string; slotIndex: number; roundIndex: number; totalRounds: number }) {
    this.server.to(`room:${payload.roomId}`).emit('room:participant_captured', payload);
  }

  @OnEvent('room.all_captured')
  onAllCaptured(payload: { roomId: string; slots: { slotIndex: number; username: string }[] }) {
    this.server.to(`room:${payload.roomId}`).emit('room:all_captured', payload);
  }

  @OnEvent('room.composed_ready')
  onComposedReady(payload: { roomId: string; photo: any; sessionResult: any }) {
    this.server.to(`room:${payload.roomId}`).emit('room:composed_ready', payload);
  }

  @OnEvent('room.shared_edit_ready')
  onSharedEditReady(payload: { roomId: string }) {
    this.server.to(`room:${payload.roomId}`).emit('room:shared_edit_ready', payload);
  }

  @OnEvent('room.shared_edit_op')
  onSharedEditOperation(payload: { roomId: string; by: string; seq: number; operation: unknown }) {
    this.server.to(`shared:${payload.roomId}`).emit('shared:op_applied', payload);
  }

  @OnEvent('room.shared_edit_expired')
  onSharedEditExpired(payload: { roomId: string; editEndsAt: string; serverNow: string }) {
    this.server.to(`room:${payload.roomId}`).emit('room:shared_edit_expired', payload);
  }

  @OnEvent('room.voice_ended')
  onVoiceEnded(payload: { roomId: string; reason: string; endedAt: string }) {
    this.server.to(`room:${payload.roomId}`).emit('room:voice_ended', payload);
  }

  private requireAccountId(client: Socket) {
    const accountId = (client.data as RoomSocketData).user?.sub;
    if (typeof accountId !== 'string' || !accountId) {
      throw new ForbiddenException('Phiên đăng nhập không hợp lệ');
    }
    return accountId;
  }

  private expireSharedLock(roomId: string, objectId: string, socketId: string) {
    const locks = this.sharedLocks.get(roomId);
    if (locks?.get(objectId)?.socketId !== socketId) return;
    locks.delete(objectId);
    this.server.to(`shared:${roomId}`).emit('shared:locks', this.serializeLocks(locks));
    if (!locks.size) this.sharedLocks.delete(roomId);
  }

  private serializeLocks(locks: Map<string, { accountId: string; socketId: string; timeout: ReturnType<typeof setTimeout> }>) {
    return Array.from(locks, ([objectId, lock]) => ({ objectId, accountId: lock.accountId }));
  }
}
