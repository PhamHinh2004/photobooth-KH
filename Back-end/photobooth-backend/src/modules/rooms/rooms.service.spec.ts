import { BadRequestException, GoneException } from '@nestjs/common';
import { Repository } from 'typeorm';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { Room, RoomStatus } from './entities/room.entity';
import { RoomParticipant } from './entities/room-participant.entity';
import { SharedDocumentStatus } from './entities/room-shared-document.entity';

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

describe('RoomsService all_participants media sync', () => {
  const createMediaService = (overrides: {
    roomRepository?: Record<string, any>;
    participantRepository?: Record<string, any>;
    recordingRepository?: Record<string, any>;
    gifRepository?: Record<string, any>;
    frameRepository?: Record<string, any>;
    photoRepository?: Record<string, any>;
    sessionResultRepository?: Record<string, any>;
    storageService?: Record<string, any>;
    frameSelectionStore?: Record<string, any>;
    captureStore?: Record<string, any>;
    eventEmitter?: Record<string, any>;
    customersService?: Record<string, any>;
  }) =>
    new RoomsService(
      (overrides.roomRepository ?? {}) as unknown as Repository<Room>,
      (overrides.participantRepository ?? {}) as unknown as Repository<RoomParticipant>,
      {} as never,
      (overrides.recordingRepository ?? {}) as never,
      (overrides.gifRepository ?? {}) as never,
      (overrides.frameRepository ?? {}) as never,
      (overrides.photoRepository ?? {}) as never,
      (overrides.sessionResultRepository ?? {}) as never,
      (overrides.storageService ?? {}) as never,
      (overrides.frameSelectionStore ?? {}) as never,
      (overrides.captureStore ?? {}) as never,
      (overrides.eventEmitter ?? { emit: jest.fn() }) as unknown as EventEmitter2,
      (overrides.customersService ?? { ensurePhotoSession: jest.fn().mockResolvedValue(undefined) }) as never,
      {} as never,
    );

  it('merges partial media updates from host and attaches them when a participant saves without media ids', async () => {
    const room = {
      id: 'room-media-1',
      room_code: 'MEDIA1',
      host_account_id: 'host-1',
      max_participants: 2,
      status: RoomStatus.CAPTURING,
      expires_at: new Date(Date.now() + 3600_000),
    };
    let storedMedia: { recordingId?: string; gifId?: string } | null = null;
    const savedResults: any[] = [];

    const roomRepository = {
      findOne: jest.fn().mockResolvedValue(room),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const participantRepository = {
      find: jest.fn().mockResolvedValue([
        { account_id: 'host-1', slot_index: 0, account: { username: 'host' } },
        { account_id: 'guest-1', slot_index: 1, account: { username: 'guest' } },
      ]),
      findOne: jest.fn().mockImplementation(({ where }: any) =>
        Promise.resolve(
          where.account_id === 'guest-1'
            ? { account_id: 'guest-1', slot_index: 1 }
            : { account_id: 'host-1', slot_index: 0 },
        ),
      ),
    };
    const photoRepository = {
      save: jest.fn().mockResolvedValue({ id: 'photo-1', processed_file_url: 'https://cdn/p.png' }),
    };
    const sessionResultRepository = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockImplementation(() => Promise.resolve(savedResults)),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      save: jest.fn().mockImplementation((payload: any) => {
        const created = { id: `sr-${savedResults.length + 1}`, ...payload };
        savedResults.push(created);
        return Promise.resolve(created);
      }),
      count: jest.fn().mockImplementation(() => Promise.resolve(savedResults.length)),
    };
    const captureStore = {
      getEditPolicy: jest.fn().mockResolvedValue('all_participants'),
      getRoomMedia: jest.fn().mockImplementation(() => Promise.resolve(storedMedia)),
      setRoomMedia: jest.fn().mockImplementation((_code: string, media: any) => {
        storedMedia = { ...(storedMedia ?? {}), ...media };
        return Promise.resolve(storedMedia);
      }),
      key: jest.fn().mockReturnValue('k'),
      deleteMany: jest.fn().mockResolvedValue(undefined),
    };
    const service = createMediaService({
      roomRepository,
      participantRepository,
      photoRepository,
      sessionResultRepository,
      storageService: { uploadFile: jest.fn().mockResolvedValue('https://cdn/file.png') },
      frameSelectionStore: { get: jest.fn().mockReturnValue('frame-1'), clear: jest.fn() },
      captureStore,
    });

    (service as any).captureSequences.set(room.id, {
      currentRound: 0,
      totalRounds: 1,
      totalSlots: 2,
      complete: true,
      capturesByRound: new Map(),
      pendingByRound: new Map(),
      timer: null,
    });

    const first = await service.markParticipantPreparedForEditing(room.id, 'host-1', 'rec-1', undefined);
    const second = await service.markParticipantPreparedForEditing(room.id, 'host-1', undefined, 'gif-1');

    expect(first).toEqual(expect.objectContaining({ recordingId: 'rec-1', allReady: false }));
    expect(second).toEqual(expect.objectContaining({ recordingId: 'rec-1', gifId: 'gif-1', allReady: false }));

    const memberProgress = await service.markParticipantPreparedForEditing(room.id, 'guest-1');
    expect(memberProgress).toEqual(
      expect.objectContaining({ allReady: true, recordingId: 'rec-1', gifId: 'gif-1' }),
    );

    const memberResult = await service.createParticipantResult(
      room.id,
      'guest-1',
      Buffer.from('orig'),
      Buffer.from('proc'),
      undefined,
      undefined,
    );

    expect(memberResult.recording_id).toBe('rec-1');
    expect(memberResult.gif_id).toBe('gif-1');
  });

  it('backfills existing participant session results when host media arrives later and resolves media in getResult', async () => {
    const room = {
      id: 'room-media-2',
      room_code: 'MEDIA2',
      host_account_id: 'host-1',
      max_participants: 2,
      status: RoomStatus.CAPTURING,
      expires_at: new Date(Date.now() + 3600_000),
    };
    const guestResult: any = {
      id: 'sr-guest',
      room_id: room.id,
      account_id: 'guest-1',
      photo_id: 'photo-guest',
      photo: { id: 'photo-guest', processed_file_url: 'https://cdn/guest.png' },
      recording_id: null,
      gif_id: null,
      recording: null,
      gif: null,
    };

    const sessionResultRepository = {
      findOne: jest.fn().mockImplementation(({ where }: any) => {
        if (where.account_id === 'guest-1') return Promise.resolve(guestResult);
        return Promise.resolve(null);
      }),
      find: jest.fn().mockResolvedValue([guestResult]),
      update: jest.fn().mockImplementation((id: string, patch: any) => {
        if (id === guestResult.id) Object.assign(guestResult, patch);
        return Promise.resolve({ affected: 1 });
      }),
    };
    const recordingRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 'rec-2', file_url: 'https://cdn/video.webm' }),
    };
    const gifRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 'gif-2', image_url: 'https://cdn/anim.gif' }),
    };

    const service = createMediaService({
      roomRepository: { findOne: jest.fn().mockResolvedValue(room) },
      participantRepository: {
        find: jest.fn().mockResolvedValue([{ account_id: 'host-1' }, { account_id: 'guest-1' }]),
      },
      recordingRepository,
      gifRepository,
      sessionResultRepository,
      captureStore: {
        getEditPolicy: jest.fn().mockResolvedValue('all_participants'),
        getRoomMedia: jest.fn().mockResolvedValue(null),
        setRoomMedia: jest.fn().mockResolvedValue({ recordingId: 'rec-2', gifId: 'gif-2' }),
      },
    });

    (service as any).captureSequences.set(room.id, {
      currentRound: 0,
      totalRounds: 1,
      totalSlots: 2,
      complete: true,
      capturesByRound: new Map(),
      pendingByRound: new Map(),
      timer: null,
    });

    await service.markParticipantPreparedForEditing(room.id, 'host-1', 'rec-2', 'gif-2');

    expect(sessionResultRepository.update).toHaveBeenCalledWith('sr-guest', {
      recording_id: 'rec-2',
      gif_id: 'gif-2',
    });

    const resultPayload = await service.getResult(room.id, 'guest-1');
    expect(resultPayload.recording).toEqual({ id: 'rec-2', file_url: 'https://cdn/video.webm' });
    expect(resultPayload.gif).toEqual({ id: 'gif-2', image_url: 'https://cdn/anim.gif' });
  });
});


describe('RoomsService group voice lifecycle & LiveKit permissions', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.LIVEKIT_API_KEY = 'devkey';
    process.env.LIVEKIT_API_SECRET = 'secret-key-for-testing-livekit-tokens-123456';
    process.env.LIVEKIT_URL = 'wss://livekit.example.test';
    delete process.env.SHARED_EDIT_DURATION_SECONDS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  const createVoiceService = (overrides: {
    roomRepository?: Record<string, any>;
    participantRepository?: Record<string, any>;
    sharedDocumentRepository?: Record<string, any>;
    frameRepository?: Record<string, any>;
    photoRepository?: Record<string, any>;
    sessionResultRepository?: Record<string, any>;
    storageService?: Record<string, any>;
    frameSelectionStore?: Record<string, any>;
    captureStore?: Record<string, any>;
    eventEmitter?: Record<string, any>;
    customersService?: Record<string, any>;
  }) => {
    const defaultManager = {
      transaction: jest.fn(async (cb: any) =>
        cb({
          getRepository: jest.fn(() => ({
            createQueryBuilder: jest.fn(() => ({
              setLock: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              getOne: jest.fn().mockResolvedValue(null),
            })),
          })),
        }),
      ),
    };
    const roomRepo = {
      manager: defaultManager,
      ...(overrides.roomRepository ?? {}),
    };
    return new RoomsService(
      roomRepo as unknown as Repository<Room>,
      (overrides.participantRepository ?? {}) as unknown as Repository<RoomParticipant>,
      (overrides.sharedDocumentRepository ?? {}) as never,
      {} as never,
      {} as never,
      (overrides.frameRepository ?? {}) as never,
      (overrides.photoRepository ?? {}) as never,
      (overrides.sessionResultRepository ?? {}) as never,
      (overrides.storageService ?? {}) as never,
      (overrides.frameSelectionStore ?? {}) as never,
      (overrides.captureStore ?? {}) as never,
      (overrides.eventEmitter ?? { emit: jest.fn() }) as unknown as EventEmitter2,
      (overrides.customersService ?? {}) as never,
      {} as never,
    );
  };

  const decodeJwtPayload = (jwt: string) => {
    const [, payload] = jwt.split('.');
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  };

  it('grants camera and microphone sources when room is active', async () => {
    const room = {
      id: 'room-voice-1',
      room_code: 'VOICE1',
      status: RoomStatus.WAITING,
      max_participants: 2,
      lobby_expires_at: null,
    };
    const service = createVoiceService({
      roomRepository: { findOne: jest.fn().mockResolvedValue(room) },
      participantRepository: {
        findOne: jest.fn().mockResolvedValue({
          id: 'p-1',
          account_id: 'acc-1',
          account: { username: 'Alice' },
        }),
      },
      captureStore: { getEditPolicy: jest.fn().mockResolvedValue('host_only') },
    });

    const result = await service.getLivekitToken(room.id, 'acc-1');
    const payload = decodeJwtPayload(result.token);

    expect(result.voiceAllowed).toBe(true);
    expect(result.voiceEndReason).toBeNull();
    expect(payload.video.canPublishSources).toEqual(['camera', 'microphone']);
  });

  it('rejects getLivekitToken when room is completed', async () => {
    const room = {
      id: 'room-voice-done',
      room_code: 'DONE01',
      status: RoomStatus.COMPLETED,
    };
    const service = createVoiceService({
      roomRepository: { findOne: jest.fn().mockResolvedValue(room) },
    });

    await expect(service.getLivekitToken(room.id, 'acc-1')).rejects.toThrow(GoneException);
  });

  it('revokes microphone grant in getLivekitToken when collaborative edit has expired', async () => {
    const room = {
      id: 'room-collab-exp',
      room_code: 'COLLAB1',
      status: RoomStatus.POST_PRODUCTION,
    };
    const service = createVoiceService({
      roomRepository: { findOne: jest.fn().mockResolvedValue(room) },
      participantRepository: {
        findOne: jest.fn().mockResolvedValue({
          id: 'p-1',
          account_id: 'acc-1',
          account: { username: 'Bob' },
        }),
      },
      captureStore: { getEditPolicy: jest.fn().mockResolvedValue('collaborative') },
      sharedDocumentRepository: {
        findOne: jest.fn().mockResolvedValue({
          roomId: room.id,
          status: SharedDocumentStatus.EDITING,
          editEndsAt: new Date(Date.now() - 5000),
        }),
      },
    });

    const result = await service.getLivekitToken(room.id, 'acc-1');
    const payload = decodeJwtPayload(result.token);

    expect(result.voiceAllowed).toBe(false);
    expect(result.voiceEndReason).toBe('shared_edit_expired');
    expect(payload.video.canPublishSources).toEqual(['camera']);
  });

  it('emits shared_edit_expired and voice_ended when shared edit deadline expires', async () => {
    const emit = jest.fn();
    const expiredAt = new Date(Date.now() - 1000);
    const service = createVoiceService({
      sharedDocumentRepository: {
        findOne: jest.fn().mockResolvedValue({
          roomId: 'room-collab-2',
          status: SharedDocumentStatus.EDITING,
          editEndsAt: expiredAt,
        }),
      },
      eventEmitter: { emit },
    });

    await service.handleSharedEditExpired('room-collab-2');
    await service.handleSharedEditExpired('room-collab-2');

    expect(emit).toHaveBeenCalledWith(
      'room.shared_edit_expired',
      expect.objectContaining({
        roomId: 'room-collab-2',
        editEndsAt: expiredAt.toISOString(),
      }),
    );
    expect(emit).toHaveBeenCalledWith(
      'room.voice_ended',
      expect.objectContaining({
        roomId: 'room-collab-2',
        reason: 'shared_edit_expired',
      }),
    );
  });

  it('returns serverNow and isExpired from getSharedDocument and triggers voice end when expired', async () => {
    const emit = jest.fn();
    const expiredAt = new Date(Date.now() - 2000);
    const service = createVoiceService({
      participantRepository: {
        findOne: jest.fn().mockResolvedValue({ id: 'p-1', account_id: 'acc-1' }),
      },
      sharedDocumentRepository: {
        findOne: jest.fn().mockResolvedValue({
          roomId: 'room-collab-3',
          status: SharedDocumentStatus.EDITING,
          editEndsAt: expiredAt,
          objects: [],
          seq: 2,
        }),
      },
      eventEmitter: { emit },
    });

    const doc = await service.getSharedDocument('room-collab-3', 'acc-1');

    expect(doc.isExpired).toBe(true);
    expect(typeof doc.serverNow).toBe('string');
    expect(emit).toHaveBeenCalledWith(
      'room.voice_ended',
      expect.objectContaining({
        roomId: 'room-collab-3',
        reason: 'shared_edit_expired',
      }),
    );
  });

  it('does not end room voice in all_participants until all participants finish saving', async () => {
    const emit = jest.fn();
    const savedResults: any[] = [];
    const room = {
      id: 'room-all-voice',
      room_code: 'ALLV1',
      host_account_id: 'host-1',
      max_participants: 2,
      status: RoomStatus.CAPTURING,
      expires_at: new Date(Date.now() + 600_000),
    };

    const service = createVoiceService({
      roomRepository: {
        findOne: jest.fn().mockResolvedValue(room),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
      },
      participantRepository: {
        findOne: jest.fn().mockImplementation(({ where }: any) =>
          Promise.resolve({ id: `p-${where.account_id}`, account_id: where.account_id, slot_index: where.account_id === 'host-1' ? 0 : 1, account: { username: where.account_id } }),
        ),
        find: jest.fn().mockResolvedValue([
          { account_id: 'host-1', slot_index: 0, account: { username: 'host-1' } },
          { account_id: 'guest-1', slot_index: 1, account: { username: 'guest-1' } },
        ]),
      },
      frameRepository: { increment: jest.fn().mockResolvedValue({ affected: 1 }) },
      photoRepository: {
        save: jest.fn().mockImplementation((payload: any) =>
          Promise.resolve({ id: `photo-${savedResults.length + 1}`, ...payload }),
        ),
      },
      sessionResultRepository: {
        findOne: jest.fn().mockResolvedValue(null),
        find: jest.fn().mockImplementation(() => Promise.resolve(savedResults)),
        save: jest.fn().mockImplementation((payload: any) => {
          const item = { id: `sr-${savedResults.length + 1}`, ...payload };
          savedResults.push(item);
          return Promise.resolve(item);
        }),
        count: jest.fn().mockImplementation(() => Promise.resolve(savedResults.length)),
      },
      storageService: { uploadFile: jest.fn().mockResolvedValue('https://cdn/img.png') },
      frameSelectionStore: { get: jest.fn().mockReturnValue('frame-1'), clear: jest.fn() },
      captureStore: {
        getEditPolicy: jest.fn().mockResolvedValue('all_participants'),
        getRoomMedia: jest.fn().mockResolvedValue(null),
        key: jest.fn().mockReturnValue('k'),
        deleteMany: jest.fn().mockResolvedValue(undefined),
      },
      customersService: { ensurePhotoSession: jest.fn().mockResolvedValue(undefined) },
      eventEmitter: { emit },
    });

    (service as any).captureSequences.set(room.id, {
      currentRound: 0,
      totalRounds: 1,
      totalSlots: 2,
      complete: true,
      capturesByRound: new Map(),
      pendingByRound: new Map(),
      timer: null,
    });

    await service.createParticipantResult(room.id, 'guest-1', Buffer.from('o'), Buffer.from('p'));
    expect(emit).not.toHaveBeenCalledWith('room.voice_ended', expect.anything());

    await service.createParticipantResult(room.id, 'host-1', Buffer.from('o'), Buffer.from('p'));
    expect(emit).toHaveBeenCalledWith(
      'room.voice_ended',
      expect.objectContaining({
        roomId: room.id,
        reason: 'room_completed',
      }),
    );
  });
});
