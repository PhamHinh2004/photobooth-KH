import { BadRequestException, GoneException } from '@nestjs/common';
import { Repository } from 'typeorm';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { Room, RoomStatus } from './entities/room.entity';
import { RoomParticipant } from './entities/room-participant.entity';

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: { EVERY_DAY_AT_3AM: '0 3 * * *' },
}));
jest.mock('@nestjs/event-emitter', () => ({
  EventEmitter2: class EventEmitter2 {},
}));

import { RoomsService } from './rooms.service';

describe('RoomsService lobby timeout', () => {
  const createService = (
    roomRepository: Record<string, any>,
    participantRepository: Record<string, any>,
    frameSelectionStore: Record<string, any> = {},
    captureStore: Record<string, any> = {},
    eventEmitter: Record<string, any> = {},
  ) => new RoomsService(
    roomRepository as unknown as Repository<Room>,
    participantRepository as unknown as Repository<RoomParticipant>,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    frameSelectionStore as never,
    captureStore as never,
    eventEmitter as unknown as EventEmitter2,
    {} as never,
    {} as never,
  );

  it('starts the deadline when the second participant joins an underfilled room', async () => {
    const room = {
      id: 'room-1',
      status: RoomStatus.SETUP,
      max_participants: 4,
      lobby_timeout_seconds: 150,
      lobby_expires_at: null,
    };
    const participant = { id: 'participant-2', room_id: room.id, account_id: 'guest-1' };
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(room),
    };
    const roomTransactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const participantTransactionRepository = {
      find: jest.fn().mockResolvedValue([{ account_id: 'host-1', slot_index: 0 }]),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn().mockResolvedValue(participant),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === Room ? roomTransactionRepository : participantTransactionRepository,
      ),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn((operation: (value: typeof manager) => Promise<unknown>) => operation(manager)),
      },
    };
    const participantRepository = {
      findOne: jest.fn().mockResolvedValue({ ...participant, account: { username: 'Guest' } }),
    };
    const eventEmitter = { emit: jest.fn() };
    const service = createService(roomRepository, participantRepository, {}, {}, eventEmitter);

    await service.join(room.id, 'guest-1');

    expect(roomTransactionRepository.update).toHaveBeenCalledWith(room.id, {
      lobby_expires_at: expect.any(Date),
    });
    expect(eventEmitter.emit).toHaveBeenCalledWith('room.participant_joined', expect.any(Object));
  });

  it('does not start a deadline when the second participant fills the room', async () => {
    const room = {
      id: 'room-1',
      status: RoomStatus.SETUP,
      max_participants: 2,
      lobby_timeout_seconds: 150,
      lobby_expires_at: null,
    };
    const participant = { id: 'participant-2', room_id: room.id, account_id: 'guest-1' };
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(room),
    };
    const roomTransactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const participantTransactionRepository = {
      find: jest.fn().mockResolvedValue([{ account_id: 'host-1', slot_index: 0 }]),
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn().mockResolvedValue(participant),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === Room ? roomTransactionRepository : participantTransactionRepository,
      ),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn((operation: (value: typeof manager) => Promise<unknown>) => operation(manager)),
      },
    };
    const participantRepository = {
      findOne: jest.fn().mockResolvedValue({ ...participant, account: { username: 'Guest' } }),
    };
    const service = createService(roomRepository, participantRepository, {}, {}, { emit: jest.fn() });

    await service.join(room.id, 'guest-1');

    expect(roomTransactionRepository.update).not.toHaveBeenCalled();
  });

  it('expires an underfilled room at its deadline and broadcasts the expiration', async () => {
    const expiredAt = new Date(Date.now() - 1000);
    const room = {
      id: 'room-1',
      room_code: 'ABC123',
      status: RoomStatus.SETUP,
      max_participants: 4,
      lobby_expires_at: expiredAt,
    };
    const expiredRoom = { ...room, status: RoomStatus.EXPIRED };
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(room),
    };
    const roomTransactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const participantTransactionRepository = {
      count: jest.fn().mockResolvedValue(1),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === Room ? roomTransactionRepository : participantTransactionRepository,
      ),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn((operation: (value: typeof manager) => Promise<unknown>) => operation(manager)),
      },
      findOne: jest.fn().mockResolvedValueOnce(room).mockResolvedValueOnce(expiredRoom),
    };
    const participantRepository = {
      find: jest.fn().mockResolvedValue([{ account_id: 'host-1' }]),
    };
    const eventEmitter = { emit: jest.fn() };
    const service = createService(
      roomRepository,
      participantRepository,
      { get: jest.fn().mockReturnValue(null) },
      { getEditPolicy: jest.fn().mockResolvedValue('all_participants') },
      eventEmitter,
    );

    const result = await service.getByCode(room.room_code);

    expect(result.status).toBe(RoomStatus.EXPIRED);
    expect(roomTransactionRepository.update).toHaveBeenCalledWith(room.id, { status: RoomStatus.EXPIRED });
    expect(eventEmitter.emit).toHaveBeenCalledWith('room.expired', { roomId: room.id });
  });

  it('keeps a full room active even if a lobby deadline is present', async () => {
    const room = {
      id: 'room-1',
      room_code: 'ABC123',
      status: RoomStatus.SETUP,
      max_participants: 4,
      lobby_expires_at: new Date(Date.now() - 1000),
    };
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(room),
    };
    const roomTransactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const participantTransactionRepository = {
      count: jest.fn().mockResolvedValue(4),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === Room ? roomTransactionRepository : participantTransactionRepository,
      ),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn((operation: (value: typeof manager) => Promise<unknown>) => operation(manager)),
      },
      findOne: jest.fn().mockResolvedValue(room),
    };
    const participantRepository = {
      find: jest.fn().mockResolvedValue([]),
    };
    const eventEmitter = { emit: jest.fn() };
    const service = createService(
      roomRepository,
      participantRepository,
      { get: jest.fn().mockReturnValue(null) },
      { getEditPolicy: jest.fn().mockResolvedValue('all_participants') },
      eventEmitter,
    );

    const result = await service.getByCode(room.room_code);

    expect(result.status).toBe(RoomStatus.SETUP);
    expect(roomTransactionRepository.update).not.toHaveBeenCalled();
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('rejects a late join after the room has expired', async () => {
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue({ id: 'room-1', status: RoomStatus.EXPIRED }),
    };
    const roomTransactionRepository = { createQueryBuilder: jest.fn().mockReturnValue(queryBuilder) };
    const manager = {
      getRepository: jest.fn(() => roomTransactionRepository),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn((operation: (value: typeof manager) => Promise<unknown>) => operation(manager)),
      },
    };
    const service = createService(roomRepository, {});

    await expect(service.join('room-1', 'guest-1')).rejects.toBeInstanceOf(GoneException);
  });

  it('resets a ready participant to joined when they leave the lobby', async () => {
    const room = { id: 'room-1', status: RoomStatus.SETUP };
    const participant = {
      id: 'participant-1',
      room_id: room.id,
      account_id: 'guest-1',
      status: 'ready',
    };
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(room),
    };
    const roomTransactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
    };
    const participantTransactionRepository = {
      findOne: jest.fn().mockResolvedValue(participant),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === Room
          ? roomTransactionRepository
          : participantTransactionRepository,
      ),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn(
          (operation: (value: typeof manager) => Promise<unknown>) =>
            operation(manager),
        ),
      },
    };
    const participantRepository = {
      findOne: jest.fn().mockImplementation(() => ({
        ...participant,
        status: 'joined',
        account: { username: 'Guest' },
      })),
    };
    const eventEmitter = { emit: jest.fn() };
    const service = createService(
      roomRepository,
      participantRepository,
      {},
      {},
      eventEmitter,
    );

    const result = await service.leaveLobby(room.id, participant.account_id);

    expect(participantTransactionRepository.update).toHaveBeenCalledWith(
      participant.id,
      { status: 'joined' },
    );
    expect(result.status).toBe('joined');
    expect(eventEmitter.emit).toHaveBeenCalledWith(
      'room.participant_left',
      expect.objectContaining({ roomId: room.id }),
    );
  });

  it('does not change participant readiness after capture has started', async () => {
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest
        .fn()
        .mockResolvedValue({ id: 'room-1', status: RoomStatus.COUNTDOWN }),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn(
          (
            operation: (manager: {
              getRepository: jest.Mock;
            }) => Promise<unknown>,
          ) =>
            operation({
              getRepository: jest.fn(() => ({
                createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
              })),
            }),
        ),
      },
    };
    const service = createService(roomRepository, {});

    await expect(
      service.leaveLobby('room-1', 'guest-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not open the studio when a participant has returned to joined status', async () => {
    const room = {
      id: 'room-1',
      status: RoomStatus.SETUP,
      host_account_id: 'host-1',
      max_participants: 2,
      lobby_expires_at: null,
    };
    const queryBuilder = {
      setLock: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(room),
    };
    const roomTransactionRepository = {
      createQueryBuilder: jest.fn().mockReturnValue(queryBuilder),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const participantTransactionRepository = {
      count: jest.fn(),
      find: jest
        .fn()
        .mockResolvedValue([{ status: 'ready' }, { status: 'joined' }]),
    };
    const manager = {
      getRepository: jest.fn((entity: unknown) =>
        entity === Room
          ? roomTransactionRepository
          : participantTransactionRepository,
      ),
    };
    const roomRepository = {
      manager: {
        transaction: jest.fn(
          (operation: (value: typeof manager) => Promise<unknown>) =>
            operation(manager),
        ),
      },
    };
    const eventEmitter = { emit: jest.fn() };
    const service = createService(roomRepository, {}, {}, {}, eventEmitter);

    await expect(service.openStudio(room.id, 'host-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(roomTransactionRepository.update).not.toHaveBeenCalled();
    expect(eventEmitter.emit).not.toHaveBeenCalledWith(
      'room.studio_opened',
      expect.anything(),
    );
  });
});
