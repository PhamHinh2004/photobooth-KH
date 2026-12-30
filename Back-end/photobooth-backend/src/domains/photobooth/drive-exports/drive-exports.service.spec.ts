import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Readable } from 'stream';

jest.mock('@nestjs/event-emitter', () => ({
  OnEvent: () => () => undefined,
  EventEmitter2: class EventEmitter2 {},
}));

import { DriveExportsService } from './drive-exports.service';
import { InternalDriveCleanupController } from './drive-exports.controller';
import {
  DriveExport,
  DriveExportStatus,
  DriveShareMode,
} from './entities/drive-export.entity';
import { AuthProvider } from '../../../core/enums/auth-provider.enum';
import { Role } from '../../../core/enums/role.enum';

describe('DriveExportsService & InternalDriveCleanupController', () => {
  const buildService = (overrides: Record<string, any> = {}) => {
    const exportStore = new Map<string, DriveExport>();
    const itemStore = new Map<string, any>();
    const settingStore = new Map<string, string>();

    const exportRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        if (where.id) return exportStore.get(where.id) ?? null;
        for (const rec of exportStore.values()) {
          if (
            rec.source_type === where.source_type &&
            rec.source_id === where.source_id
          ) {
            return rec;
          }
        }
        return null;
      }),
      create: jest.fn((data: any) => ({
        id: 'exp-1',
        created_at: new Date(),
        attempts: 0,
        uploaded_files: 0,
        total_files: 0,
        shared_emails: [],
        unshared_emails: [],
        drive_folder_id: null,
        drive_folder_url: null,
        expires_at: null,
        reminded_at: null,
        deleted_at: null,
        error: null,
        finished_at: null,
        ...data,
      })),
      save: jest.fn(async (rec: DriveExport) => {
        exportStore.set(rec.id, { ...rec });
        return exportStore.get(rec.id)!;
      }),
      update: jest.fn(async (id: string, patch: any) => {
        const cur = exportStore.get(id);
        if (cur) exportStore.set(id, { ...cur, ...patch });
      }),
      find: jest.fn(async () => Array.from(exportStore.values())),
      ...overrides.exportRepo,
    };

    const itemRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        return itemStore.get(`${where.export_id}:${where.photo_key}`) ?? null;
      }),
      create: jest.fn((data: any) => ({ ...data })),
      save: jest.fn(async (item: any) => {
        itemStore.set(`${item.export_id}:${item.photo_key}`, { ...item });
        return item;
      }),
      delete: jest.fn(async () => undefined),
      ...overrides.itemRepo,
    };

    const settingRepo = {
      findOne: jest.fn(async ({ where }: any) => {
        const val = settingStore.get(where.key);
        return val ? { key: where.key, value: val } : null;
      }),
      save: jest.fn(async (row: { key: string; value: string }) => {
        settingStore.set(row.key, row.value);
        return row;
      }),
      ...overrides.settingRepo,
    };

    const roomRepo = {
      findOne: jest.fn(async () => ({
        id: '11111111-1111-4111-8111-111111111111',
        room_code: 'AB12CD',
        name: 'Phòng Bạn Thân',
        host_account_id: 'host-1',
      })),
      find: jest.fn(async () => [
        {
          id: '11111111-1111-4111-8111-111111111111',
          room_code: 'AB12CD',
          name: 'Phòng Bạn Thân',
          host_account_id: 'host-1',
        },
      ]),
      ...overrides.roomRepo,
    };

    const participantRepo = {
      find: jest.fn(async () => [
        {
          room_id: '11111111-1111-4111-8111-111111111111',
          account_id: 'host-1',
          account: {
            id: 'host-1',
            username: 'HostUser',
            email: 'host@gmail.com',
            authProvider: AuthProvider.GOOGLE,
          },
        },
        {
          room_id: '11111111-1111-4111-8111-111111111111',
          account_id: 'member-2',
          account: {
            id: 'member-2',
            username: 'YahooUser',
            email: 'friend@yahoo.com',
            authProvider: AuthProvider.LOCAL,
          },
        },
      ]),
      findOne: jest.fn(async ({ where }: any) =>
        where.account_id === 'host-1' || where.account_id === 'member-2'
          ? { room_id: where.room_id, account_id: where.account_id }
          : null,
      ),
      ...overrides.participantRepo,
    };

    const sessionResultRepo = {
      find: jest.fn(async () => [
        {
          account_id: 'host-1',
          account: { username: 'HostUser' },
          photo: { processed_file_url: 'https://r2.example.com/photos/group/p1.png' },
          recording: { file_url: 'https://r2.example.com/recordings/v1.webm' },
          gif: null,
        },
      ]),
      ...overrides.sessionResultRepo,
    };

    const driveClient = {
      createFolder: jest
        .fn()
        .mockResolvedValueOnce({ id: 'root-folder-id', url: 'https://drive.google.com/drive/folders/root' })
        .mockResolvedValueOnce({ id: 'room-folder-id', url: 'https://drive.google.com/drive/folders/room' }),
      uploadMedia: jest.fn().mockResolvedValue('drive-file-id'),
      shareUser: jest.fn().mockResolvedValue(undefined),
      shareAnyone: jest.fn().mockResolvedValue(undefined),
      revokeAnyonePermission: jest.fn().mockResolvedValue(undefined),
      getParents: jest.fn().mockResolvedValue(['root-folder-id']),
      remove: jest.fn().mockResolvedValue(undefined),
      ...overrides.driveClient,
    };

    const storageService = {
      getObjectStream: jest.fn(async (url: string) => ({
        stream: Readable.from(Buffer.from('data')),
        key: url.replace('https://r2.example.com/', ''),
        mimeType: url.endsWith('.webm') ? 'video/webm' : 'image/png',
        ext: url.endsWith('.webm') ? 'webm' : 'png',
      })),
    };

    const notificationsService = {
      create: jest.fn().mockResolvedValue({}),
    };

    const mailService = {
      sendAlbumReadyEmail: jest.fn().mockResolvedValue(undefined),
      sendAlbumExpiringEmail: jest.fn().mockResolvedValue(undefined),
    };

    const cfgMap: Record<string, any> = {
      'r2.publicUrl': 'https://r2.example.com',
      'app.frontendUrl': 'https://photobooth.vercel.app',
      DRIVE_ROOT_FOLDER_NAME: 'KH BOOTH',
      DRIVE_TTL_DAYS: 7,
      DRIVE_REMIND_BEFORE_DAYS: 2,
      CRON_SECRET: 'super-secret-cron-token',
      ...overrides.cfg,
    };
    const cfg = {
      get: jest.fn((key: string) => cfgMap[key]),
    };

    const service = new DriveExportsService(
      exportRepo as any,
      itemRepo as any,
      settingRepo as any,
      roomRepo as any,
      participantRepo as any,
      sessionResultRepo as any,
      { findOne: jest.fn() } as any,
      { find: jest.fn(async () => []) } as any,
      driveClient as any,
      storageService as any,
      notificationsService as any,
      mailService as any,
      cfg as any,
    );

    return {
      service,
      exportStore,
      itemStore,
      settingStore,
      driveClient,
      notificationsService,
      mailService,
      cfg,
    };
  };

  it('creates root folder, uploads PNG + WebM sequentially, shares Google members, and flags non-Google emails', async () => {
    const { service, exportStore, settingStore, driveClient, mailService } = buildService();
    const roomId = '11111111-1111-4111-8111-111111111111';

    exportStore.set('exp-1', {
      id: 'exp-1',
      source_type: 'room',
      source_id: roomId,
      status: DriveExportStatus.PENDING,
      share_mode: DriveShareMode.MEMBERS,
      shared_emails: [],
      unshared_emails: [],
      drive_folder_id: null,
      drive_folder_url: null,
      total_files: 0,
      uploaded_files: 0,
      error: null,
      attempts: 0,
      expires_at: null,
      reminded_at: null,
      deleted_at: null,
      requested_by: 'host-1',
      requester: {} as any,
      created_at: new Date(),
      finished_at: null,
    });

    await service.run('exp-1');

    const saved = exportStore.get('exp-1')!;
    expect(settingStore.get('drive_root_folder_id')).toBe('root-folder-id');
    expect(saved.status).toBe(DriveExportStatus.DONE);
    expect(saved.uploaded_files).toBe(2);
    expect(saved.drive_folder_url).toBe('https://drive.google.com/drive/folders/room');
    expect(saved.shared_emails).toEqual(['host@gmail.com']);
    expect(saved.unshared_emails).toEqual(['friend@yahoo.com']);
    expect(driveClient.uploadMedia).toHaveBeenCalledTimes(2);
    expect(driveClient.shareUser).toHaveBeenCalledWith(
      'room-folder-id',
      'host@gmail.com',
      true,
      expect.stringContaining('KH Booth'),
    );
    expect(mailService.sendAlbumReadyEmail).toHaveBeenCalledTimes(2);
    expect(mailService.sendAlbumReadyEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'host@gmail.com',
        driveFolderUrl: 'https://drive.google.com/drive/folders/room',
        photoPreviews: [
          expect.objectContaining({
            url: 'https://r2.example.com/photos/group/p1.png',
          }),
        ],
        videoUrl: 'https://r2.example.com/recordings/v1.webm',
      }),
    );
  });

  it('skips already uploaded items and reuses existing Drive folder on retry', async () => {
    const { service, exportStore, itemStore, settingStore, driveClient } = buildService({
      driveClient: {
        createFolder: jest.fn(),
        uploadMedia: jest.fn().mockResolvedValue('drive-video-id'),
        shareUser: jest.fn().mockResolvedValue(undefined),
        shareAnyone: jest.fn().mockResolvedValue(undefined),
        getParents: jest.fn().mockResolvedValue(['root-folder-id']),
      },
    });
    const roomId = '11111111-1111-4111-8111-111111111111';
    settingStore.set('drive_root_folder_id', 'root-folder-id');

    itemStore.set('exp-1:photos/group/p1.png', {
      export_id: 'exp-1',
      photo_key: 'photos/group/p1.png',
      file_name: '001.png',
      mime_type: 'image/png',
      drive_file_id: 'existing-photo-id',
      status: 'DONE',
    });

    exportStore.set('exp-1', {
      id: 'exp-1',
      source_type: 'room',
      source_id: roomId,
      status: DriveExportStatus.FAILED,
      share_mode: DriveShareMode.LINK,
      shared_emails: [],
      unshared_emails: [],
      drive_folder_id: 'existing-folder-id',
      drive_folder_url: 'https://drive.google.com/drive/folders/existing',
      total_files: 2,
      uploaded_files: 1,
      error: 'Network interrupted',
      attempts: 1,
      expires_at: null,
      reminded_at: null,
      deleted_at: null,
      requested_by: 'host-1',
      requester: {} as any,
      created_at: new Date(),
      finished_at: null,
    });

    await service.run('exp-1');

    expect(driveClient.createFolder).not.toHaveBeenCalled();
    expect(driveClient.uploadMedia).toHaveBeenCalledTimes(1);
    expect(driveClient.shareAnyone).toHaveBeenCalledWith('existing-folder-id');
    expect(exportStore.get('exp-1')!.status).toBe(DriveExportStatus.DONE);
  });

  it('blocks non-participants from reading room Drive export URL', async () => {
    const { service } = buildService();
    await expect(
      service.getBySource('room', '11111111-1111-4111-8111-111111111111', {
        id: 'outsider-999',
        role: Role.CUSTOMER,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('forces MEMBERS share mode for non-admin requests and rejects non-admin share mode changes', async () => {
    const { service, exportStore } = buildService();
    jest.spyOn(service, 'run').mockResolvedValue(undefined);

    await service.requestByUser(
      'room',
      '11111111-1111-4111-8111-111111111111',
      { id: 'host-1', role: Role.CUSTOMER },
      DriveShareMode.LINK,
    );

    expect(exportStore.get('exp-1')!.share_mode).toBe(DriveShareMode.MEMBERS);

    await expect(
      service.updateShareMode('exp-1', DriveShareMode.LINK, {
        id: 'host-1',
        role: Role.CUSTOMER,
      }),
    ).rejects.toThrow(ForbiddenException);

    expect(exportStore.get('exp-1')!.share_mode).toBe(DriveShareMode.MEMBERS);
  });

  it('lets admin select LINK share mode when creating a Drive export', async () => {
    const { service, exportStore } = buildService();
    jest.spyOn(service, 'run').mockResolvedValue(undefined);

    await service.requestByUser(
      'room',
      '11111111-1111-4111-8111-111111111111',
      { id: 'admin-1', role: Role.ADMIN },
      DriveShareMode.LINK,
    );

    expect(exportStore.get('exp-1')!.share_mode).toBe(DriveShareMode.LINK);
  });

  it('verifies parent folder before cleanup deletion and refuses folders outside KH BOOTH root', async () => {
    const { service, settingStore, driveClient } = buildService({
      exportRepo: {
        find: jest
          .fn()
          .mockResolvedValueOnce([]) // soon for reminder
          .mockResolvedValueOnce([
            {
              id: 'exp-expired',
              source_type: 'room',
              source_id: '11111111-1111-4111-8111-111111111111',
              status: DriveExportStatus.DONE,
              drive_folder_id: 'wrong-parent-folder',
              expires_at: new Date(Date.now() - 3600_000),
              deleted_at: null,
            },
          ]),
        update: jest.fn(),
        save: jest.fn(),
      },
      driveClient: {
        getParents: jest.fn().mockResolvedValue(['some-other-parent']),
        remove: jest.fn(),
      },
    });
    settingStore.set('drive_root_folder_id', 'expected-root-id');

    const res = await service.cleanup();
    expect(res.deleted).toBe(0);
    expect(res.failed).toBe(1);
    expect(driveClient.remove).not.toHaveBeenCalled();
  });

  it('validates x-cron-secret with constant-time check on internal cleanup controller', async () => {
    const { service, cfg } = buildService();
    jest.spyOn(service, 'cleanup').mockResolvedValue({ reminded: 1, deleted: 2, failed: 0 });
    const controller = new InternalDriveCleanupController(service, cfg as any);

    await expect(controller.cleanup(undefined)).rejects.toThrow(UnauthorizedException);
    await expect(controller.cleanup('wrong-secret')).rejects.toThrow(UnauthorizedException);
    await expect(controller.cleanup('super-secret-cron-token')).resolves.toEqual({
      reminded: 1,
      deleted: 2,
      failed: 0,
    });
  });

  it('allows admin to list Drive folders with stats and delete a folder early, while blocking non-admins', async () => {
    const { service, exportStore, settingStore, driveClient } = buildService();
    settingStore.set('drive_root_folder_id', 'root-folder-id');
    exportStore.set('exp-1', {
      id: 'exp-1',
      source_type: 'room',
      source_id: '11111111-1111-4111-8111-111111111111',
      status: DriveExportStatus.DONE,
      share_mode: DriveShareMode.MEMBERS,
      shared_emails: ['host@gmail.com'],
      unshared_emails: [],
      drive_folder_id: 'room-folder-id',
      drive_folder_url: 'https://drive.google.com/drive/folders/room',
      total_files: 3,
      uploaded_files: 3,
      error: null,
      attempts: 1,
      expires_at: new Date(Date.now() + 24 * 3600_000),
      reminded_at: null,
      deleted_at: null,
      requested_by: 'host-1',
      requester: { id: 'host-1', username: 'HostUser', email: 'host@gmail.com' } as any,
      created_at: new Date(),
      finished_at: new Date(),
    });

    await expect(
      service.listForAdmin({}, { id: 'user-1', role: Role.CUSTOMER }),
    ).rejects.toThrow(ForbiddenException);

    const listRes = await service.listForAdmin(
      { search: 'AB12CD' },
      { id: 'admin-1', role: Role.ADMIN },
    );
    expect(listRes.total).toBe(1);
    expect(listRes.stats.active).toBe(1);
    expect(listRes.stats.expiringSoon).toBe(1);
    expect(listRes.rootFolder.id).toBe('root-folder-id');
    expect(listRes.data[0].sourceCode).toBe('AB12CD');

    const delRes = await service.deleteFolderEarlyByAdmin('exp-1', {
      id: 'admin-1',
      role: Role.ADMIN,
    });
    expect(driveClient.remove).toHaveBeenCalledWith('room-folder-id');
    expect(delRes.status).toBe(DriveExportStatus.EXPIRED);
    expect(delRes.driveFolderUrl).toBeNull();
  });

  it('collects booking session media and notifies customer when booking Drive export completes', async () => {
    const bookingId = '22222222-2222-4222-8222-222222222222';
    const bookingRepo = {
      findOne: jest.fn(async () => ({
        id: bookingId,
        account_id: 'cust-1',
        event_type: 'Sinh Nhật',
        contact_name: 'Minh Hoàng',
        email: 'hoang@gmail.com',
        account: { id: 'cust-1', email: 'hoang@gmail.com', authProvider: AuthProvider.GOOGLE },
      })),
    };
    const { service, exportStore, settingStore, driveClient, notificationsService, mailService } =
      buildService({
        sessionResultRepo: {
          find: jest.fn(async () => [
            {
              booking_id: bookingId,
              photo: { processed_file_url: 'https://r2.example.com/bookings/b1/p1.png' },
              recording: { file_url: 'https://r2.example.com/bookings/b1/v1.webm' },
              gif: { image_url: 'https://r2.example.com/bookings/b1/g1.gif' },
            },
          ]),
        },
        driveClient: {
          createFolder: jest.fn().mockResolvedValueOnce({
            id: 'booking-folder-id',
            url: 'https://drive.google.com/drive/folders/booking',
          }),
          uploadMedia: jest.fn().mockResolvedValue('drive-file-id'),
          shareUser: jest.fn().mockResolvedValue(undefined),
          shareAnyone: jest.fn().mockResolvedValue(undefined),
          getParents: jest.fn().mockResolvedValue(['root-folder-id']),
        },
      });

    // Inject bookingRepo into service for this test
    (service as any).bookingRepo = bookingRepo;
    settingStore.set('drive_root_folder_id', 'root-folder-id');

    exportStore.set('exp-bk-1', {
      id: 'exp-bk-1',
      source_type: 'booking',
      source_id: bookingId,
      status: DriveExportStatus.PENDING,
      share_mode: DriveShareMode.MEMBERS,
      shared_emails: [],
      unshared_emails: [],
      drive_folder_id: null,
      drive_folder_url: null,
      total_files: 0,
      uploaded_files: 0,
      error: null,
      attempts: 0,
      expires_at: null,
      reminded_at: null,
      deleted_at: null,
      requested_by: 'admin-1',
      requester: {} as any,
      created_at: new Date(),
      finished_at: null,
    });

    await service.run('exp-bk-1');

    expect(driveClient.uploadMedia).toHaveBeenCalledTimes(3);
    expect(notificationsService.create).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient_account_id: 'cust-1',
        entity_type: 'booking_album',
        entity_id: bookingId,
      }),
    );
    expect(mailService.sendAlbumReadyEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        toEmail: 'hoang@gmail.com',
        sourceType: 'booking',
        hasVideo: true,
        hasGif: true,
        photoCount: 1,
      }),
    );
  });

  it('auto-triggers booking Drive export on booking.album_delivered and falls back to LINK share for non-Google emails', async () => {
    const bookingId = '33333333-3333-4333-8333-333333333333';
    const bookingRepo = {
      findOne: jest.fn(async () => ({
        id: bookingId,
        account_id: 'cust-yahoo',
        event_type: 'Tiệc Công Ty',
        contact_name: 'Anh Khoa',
        email: 'khoa@company.vn',
        account: { id: 'cust-yahoo', email: 'khoa@company.vn', authProvider: AuthProvider.LOCAL },
      })),
    };
    const { service, exportStore, settingStore, driveClient } = buildService({
      sessionResultRepo: {
        find: jest.fn(async () => [
          {
            booking_id: bookingId,
            photo: { processed_file_url: 'https://r2.example.com/bookings/b2/p1.png' },
            recording: null,
            gif: null,
          },
        ]),
      },
      driveClient: {
        createFolder: jest.fn().mockResolvedValueOnce({
          id: 'bk-non-google-folder',
          url: 'https://drive.google.com/drive/folders/bk-non-google',
        }),
        uploadMedia: jest.fn().mockResolvedValue('drive-file-id'),
        shareUser: jest.fn().mockResolvedValue(undefined),
        shareAnyone: jest.fn().mockResolvedValue(undefined),
        getParents: jest.fn().mockResolvedValue(['root-folder-id']),
      },
    });
    (service as any).bookingRepo = bookingRepo;
    settingStore.set('drive_root_folder_id', 'root-folder-id');

    await service.onBookingAlbumDelivered({ bookingId, adminId: 'admin-1' });
    await new Promise((r) => setTimeout(r, 20));

    const rec = Array.from(exportStore.values()).find((r) => r.source_id === bookingId);
    expect(rec).toBeDefined();
    expect(rec?.share_mode).toBe(DriveShareMode.LINK);
    expect(driveClient.shareAnyone).toHaveBeenCalledWith('bk-non-google-folder');
    expect(driveClient.shareUser).not.toHaveBeenCalled();
  });
});
