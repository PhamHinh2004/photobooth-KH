import type { JwtService } from '@nestjs/jwt';
import type { Server, Socket } from 'socket.io';
import type { RoomsService } from './rooms.service';

jest.mock('@nestjs/event-emitter', () => ({
  OnEvent: () => () => undefined,
}));
jest.mock('./rooms.service', () => ({
  RoomsService: class RoomsService {},
}));

import { RoomGateway } from './room.gateway';

describe('RoomGateway editing preparation barrier', () => {
  const createGateway = (allReady: boolean) => {
    const roomsService = {
      markParticipantPreparedForEditing: jest.fn().mockResolvedValue({
        roomId: 'room-1',
        readyCount: allReady ? 2 : 1,
        totalCount: 2,
        allReady,
      }),
    };
    const gateway = new RoomGateway(
      {} as JwtService,
      roomsService as unknown as RoomsService,
    );
    const emit = jest.fn();
    gateway.server = {
      to: jest.fn().mockReturnValue({ emit }),
    } as unknown as Server;
    const client = {
      data: { user: { sub: 'account-1' } },
    } as unknown as Socket;

    return { gateway, roomsService, emit, client };
  };

  it('broadcasts progress but waits until every participant is prepared', async () => {
    const { gateway, emit, client } = createGateway(false);

    await gateway.handleEditingPrepared({ roomId: 'room-1' }, client);

    expect(emit).toHaveBeenCalledWith('room:editing_progress', {
      roomId: 'room-1',
      readyCount: 1,
      totalCount: 2,
      allReady: false,
    });
    expect(emit).not.toHaveBeenCalledWith(
      'room:editing_ready',
      expect.anything(),
    );
  });

  it('broadcasts editing_ready after the last participant is prepared', async () => {
    const { gateway, roomsService, emit, client } = createGateway(true);

    await gateway.handleEditingPrepared({ roomId: 'room-1' }, client);

    expect(roomsService.markParticipantPreparedForEditing).toHaveBeenCalledWith(
      'room-1',
      'account-1',
    );
    expect(emit).toHaveBeenCalledWith('room:editing_progress', {
      roomId: 'room-1',
      readyCount: 2,
      totalCount: 2,
      allReady: true,
    });
    expect(emit).toHaveBeenCalledWith('room:editing_ready', {
      roomId: 'room-1',
    });
  });
});
