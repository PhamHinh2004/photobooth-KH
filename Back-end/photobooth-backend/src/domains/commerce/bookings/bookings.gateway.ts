import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { OnEvent } from '@nestjs/event-emitter';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { BookingsService } from './bookings.service';

@WebSocketGateway({
  namespace: '/bookings',
  cors: { origin: true },
})
export class BookingsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(BookingsGateway.name);

  constructor(private readonly bookingsService: BookingsService) {}

  handleConnection(client: Socket) {
    this.logger.debug(`Client connected to /bookings: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client disconnected from /bookings: ${client.id}`);
  }

  @SubscribeMessage('join:date')
  async handleJoinDate(
    @MessageBody() dateStr: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;

    // Rời các room date cũ trước khi vào room mới
    for (const room of client.rooms) {
      if (room.startsWith('date:')) {
        client.leave(room);
      }
    }

    const roomName = `date:${dateStr}`;
    client.join(roomName);
    this.logger.debug(`Client ${client.id} joined ${roomName}`);

    try {
      const slots = await this.bookingsService.getOccupiedSlots(dateStr);
      client.emit('slots:updated', { date: dateStr, slots });
    } catch (err: any) {
      this.logger.warn(`Failed initial slots push for ${dateStr}: ${err?.message}`);
    }
  }

  @SubscribeMessage('leave:date')
  handleLeaveDate(
    @MessageBody() dateStr: string,
    @ConnectedSocket() client: Socket,
  ) {
    if (!dateStr) return;
    client.leave(`date:${dateStr}`);
  }

  @OnEvent('booking.slots_changed')
  async handleSlotsChanged(payload: { dates?: string[] }) {
    const dates = payload?.dates || [];
    for (const dateStr of dates) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
      const roomName = `date:${dateStr}`;
      try {
        const slots = await this.bookingsService.getOccupiedSlots(dateStr);
        this.server.to(roomName).emit('slots:updated', { date: dateStr, slots });
      } catch (err: any) {
        this.logger.warn(`Failed broadcasting slots for ${dateStr}: ${err?.message}`);
      }
    }
  }
}
