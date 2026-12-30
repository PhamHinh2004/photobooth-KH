import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
} from '@nestjs/websockets';
import { OnEvent } from '@nestjs/event-emitter';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ChatSession } from './entities/chat-session.entity';
import { ChatMessage } from './entities/chat-message.entity';

@WebSocketGateway({
  namespace: '/chat',
  cors: { origin: true, credentials: true },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(private readonly jwtService: JwtService) {}

  handleConnection(client: Socket) {
    const rawToken = client.handshake.auth?.token || client.handshake.query?.token;
    if (!rawToken) {
      this.logger.debug(`No token provided for client on /chat: ${client.id}`);
      return;
    }

    try {
      const tokenStr = typeof rawToken === 'string' ? rawToken : String(rawToken);
      const cleanToken = tokenStr.startsWith('Bearer ') ? tokenStr.slice(7) : tokenStr;
      const payload = this.jwtService.verify(cleanToken);
      const accountId = payload?.sub || payload?.id;

      if (!accountId) {
        this.logger.debug(`Token missing subject for client: ${client.id}`);
        return;
      }

      client.data.user = payload;
      client.join(`account:${accountId}`);

      const userRole = String(payload?.role || '').toLowerCase();
      if (userRole === 'admin' || userRole === 'staff') {
        client.join('admin:inbox');
        this.logger.log(`Admin ${accountId} connected to /chat and joined admin:inbox`);
      }
    } catch (err: any) {
      this.logger.debug(`Invalid token on /chat connection for client ${client.id}: ${err?.message}`);
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client disconnected from /chat: ${client.id}`);
  }

  @SubscribeMessage('join:session')
  handleJoinSession(
    @MessageBody() sessionId: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (!sessionId) return { success: false, message: 'Missing sessionId' };
    const room = `chat:${sessionId}`;
    client.join(room);
    this.logger.debug(`Client ${client.id} joined room ${room}`);
    return { success: true, room };
  }

  @SubscribeMessage('leave:session')
  handleLeaveSession(
    @MessageBody() sessionId: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (!sessionId) return;
    const room = `chat:${sessionId}`;
    client.leave(room);
    this.logger.debug(`Client ${client.id} left room ${room}`);
    return { success: true };
  }

  @OnEvent('chat.message.created')
  handleMessageCreated(msg: ChatMessage) {
    if (!msg || !msg.sessionId) return;
    this.server.to(`chat:${msg.sessionId}`).emit('chat:message', msg);

    // Chỉ phát inbox:message_preview cho Admin nếu tin nhắn thuộc ca hỗ trợ
    if (msg.role === 'admin' || msg.role === 'system') {
      this.server.to('admin:inbox').emit('inbox:message_preview', {
        sessionId: msg.sessionId,
        role: msg.role,
        content: msg.content,
        createdAt: msg.createdAt,
      });
    }
  }

  @OnEvent('chat.inbox.preview')
  handleInboxPreview(data: {
    sessionId: string;
    role: string;
    content: string;
    createdAt: Date;
  }) {
    if (!data || !data.sessionId) return;
    this.server.to('admin:inbox').emit('inbox:message_preview', data);
  }

  @OnEvent('chat.session.updated')
  handleSessionUpdated(session: ChatSession) {
    if (!session || !session.id) return;
    this.server.to(`chat:${session.id}`).emit('chat:session-updated', session);
    this.server.to('admin:inbox').emit('inbox:changed', session);
  }

  @OnEvent('chat.handoff_requested')
  handleHandoffRequested(session: ChatSession) {
    // Đã được phát qua chat.session.updated nên không emit lặp lại để tránh duplicate notification
    this.logger.debug(`Chat handoff requested for session: ${session?.id}`);
  }
}

