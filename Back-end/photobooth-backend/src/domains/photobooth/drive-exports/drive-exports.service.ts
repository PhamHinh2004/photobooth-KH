import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, LessThanOrEqual, IsNull, Repository } from 'typeorm';

import {
  DriveExport,
  DriveExportSourceType,
  DriveExportStatus,
  DriveShareMode,
} from './entities/drive-export.entity';
import { AdminQueryDriveExportsDto } from './dto/drive-export.dto';
import { DriveExportItem } from './entities/drive-export-item.entity';
import { AppSetting } from './entities/app-setting.entity';
import { GoogleDriveClient } from './google-drive.client';
import { StorageService } from '../../../infrastructure/storage/storage.service';
import { Room } from '../rooms/entities/room.entity';
import { RoomParticipant } from '../rooms/entities/room-participant.entity';
import { SessionResult, SessionType } from '../session-results/entities/session-result.entity';
import { Booking } from '../../commerce/bookings/entities/booking.entity';
import { Account } from '../../identity/accounts/entities/account.entity';
import { Role } from '../../../core/enums/role.enum';
import { AuthProvider } from '../../../core/enums/auth-provider.enum';
import { NotificationsService } from '../../engagement/notifications/notifications.service';
import { NotificationType } from '../../engagement/notifications/entities/notification.entity';
import { MailService } from '../../../infrastructure/mail/mail.service';

interface MediaEntry {
  url: string;
  key: string;
  fileName: string;
  mimeType: string;
}

const STALE_UPLOADING_MS = 30 * 60 * 1000;
const DRIVE_ROOT_SETTING_KEY = 'drive_root_folder_id';

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

function sanitizeFilePart(value: string): string {
  return (value || 'member')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'member';
}

function extractExtFromUrl(url: string, fallback: string): string {
  const clean = url.split('?')[0];
  const dot = clean.lastIndexOf('.');
  if (dot < 0) return fallback;
  const ext = clean.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{2,5}$/.test(ext) ? ext : fallback;
}

function mimeFromExt(ext: string): string {
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    webm: 'video/webm',
    mp4: 'video/mp4',
  };
  return map[ext] ?? 'application/octet-stream';
}

@Injectable()
export class DriveExportsService {
  private readonly logger = new Logger(DriveExportsService.name);
  private readonly activeExports = new Set<string>();

  constructor(
    @InjectRepository(DriveExport)
    private readonly exportRepo: Repository<DriveExport>,
    @InjectRepository(DriveExportItem)
    private readonly itemRepo: Repository<DriveExportItem>,
    @InjectRepository(AppSetting)
    private readonly settingRepo: Repository<AppSetting>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
    @InjectRepository(RoomParticipant)
    private readonly participantRepo: Repository<RoomParticipant>,
    @InjectRepository(SessionResult)
    private readonly sessionResultRepo: Repository<SessionResult>,
    @InjectRepository(Booking)
    private readonly bookingRepo: Repository<Booking>,
    @InjectRepository(Account)
    private readonly accountRepo: Repository<Account>,
    private readonly driveClient: GoogleDriveClient,
    private readonly storageService: StorageService,
    private readonly notificationsService: NotificationsService,
    private readonly mailService: MailService,
    private readonly cfg: ConfigService,
  ) {}

  @OnEvent('room.all_media_ready')
  async onRoomAllMediaReady(payload: { roomId: string }) {
    try {
      if (!payload?.roomId) return;
      const room = await this.roomRepo.findOne({ where: { id: payload.roomId } });
      if (!room) return;
      await this.requestInternal('room', room.id, room.host_account_id, DriveShareMode.MEMBERS);
    } catch (err: any) {
      this.logger.error(
        `Lỗi kích hoạt Drive export cho phòng ${payload?.roomId}: ${err?.message}`,
        err?.stack,
      );
    }
  }

  @OnEvent('booking.album_delivered')
  async onBookingAlbumDelivered(payload: {
    bookingId: string;
    adminId?: string;
    shareMode?: DriveShareMode;
  }) {
    try {
      if (!payload?.bookingId) return;
      const booking = await this.bookingRepo.findOne({
        where: { id: payload.bookingId },
        relations: { account: true },
      });
      if (!booking) return;

      const requestedBy = payload.adminId || booking.account_id;
      const targetEmail = (booking.email || booking.account?.email || '').trim().toLowerCase();
      const canShareMember = this.isGoogleCompatibleEmail(booking.account, targetEmail);
      const effectiveShareMode =
        payload.shareMode || (canShareMember ? DriveShareMode.MEMBERS : DriveShareMode.LINK);

      await this.requestInternal('booking', booking.id, requestedBy, effectiveShareMode);
    } catch (err: any) {
      this.logger.error(
        `Lỗi kích hoạt Drive export khi bàn giao booking ${payload?.bookingId}: ${err?.message}`,
        err?.stack,
      );
    }
  }

  async requestByUser(
    sourceType: DriveExportSourceType,
    sourceId: string,
    user: { id: string; role?: Role },
    shareMode: DriveShareMode = DriveShareMode.MEMBERS,
  ) {
    await this.assertCanManageSource(sourceType, sourceId, user);
    const effectiveShareMode =
      user.role === Role.ADMIN ? shareMode : DriveShareMode.MEMBERS;
    const rec = await this.requestInternal(sourceType, sourceId, user.id, effectiveShareMode);
    return this.sanitizeForResponse(rec);
  }

  private async requestInternal(
    sourceType: DriveExportSourceType,
    sourceId: string,
    requestedBy: string,
    shareMode: DriveShareMode,
  ): Promise<DriveExport> {
    let rec = await this.exportRepo.findOne({
      where: { source_type: sourceType, source_id: sourceId },
    });

    if (!rec) {
      rec = this.exportRepo.create({
        source_type: sourceType,
        source_id: sourceId,
        requested_by: requestedBy,
        share_mode: shareMode,
        status: DriveExportStatus.PENDING,
        shared_emails: [],
        unshared_emails: [],
        total_files: 0,
        uploaded_files: 0,
      });
      rec = await this.exportRepo.save(rec);
    } else if (
      rec.status === DriveExportStatus.EXPIRED ||
      rec.status === DriveExportStatus.FAILED
    ) {
      if (rec.deleted_at) {
        rec.drive_folder_id = null;
        rec.drive_folder_url = null;
        rec.deleted_at = null;
        await this.itemRepo.delete({ export_id: rec.id });
      }
      rec.share_mode = shareMode;
      rec.status = DriveExportStatus.PENDING;
      rec.error = null;
      rec = await this.exportRepo.save(rec);
    } else {
      return rec;
    }

    this.triggerBackgroundRun(rec.id);
    return rec;
  }

  private triggerBackgroundRun(exportId: string) {
    if (this.activeExports.has(exportId)) return;
    this.activeExports.add(exportId);
    void this.run(exportId)
      .catch((err) => this.markFailed(exportId, err))
      .finally(() => {
        this.activeExports.delete(exportId);
      });
  }

  async getBySource(
    sourceType: DriveExportSourceType,
    sourceId: string,
    user: { id: string; role?: Role },
  ) {
    await this.assertCanViewSource(sourceType, sourceId, user);
    let rec = await this.exportRepo.findOne({
      where: { source_type: sourceType, source_id: sourceId },
    });

    if (!rec) {
      throw new NotFoundException('Chưa có tiến trình lưu Google Drive cho nguồn này');
    }

    if (
      rec.status === DriveExportStatus.UPLOADING &&
      !this.activeExports.has(rec.id) &&
      Date.now() - rec.created_at.getTime() > STALE_UPLOADING_MS
    ) {
      rec.status = DriveExportStatus.FAILED;
      rec.error = 'Tiến trình tải lên bị gián đoạn. Vui lòng bấm Thử lại.';
      rec = await this.exportRepo.save(rec);
    }

    return this.sanitizeForResponse(rec);
  }

  async retry(exportId: string, user: { id: string; role?: Role }) {
    const rec = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!rec) throw new NotFoundException('Bản ghi xuất Drive không tồn tại');

    await this.assertCanManageSource(rec.source_type, rec.source_id, user);

    const isStaleUploading =
      rec.status === DriveExportStatus.UPLOADING &&
      !this.activeExports.has(rec.id);

    if (rec.status !== DriveExportStatus.FAILED && !isStaleUploading) {
      throw new BadRequestException('Chỉ có thể thử lại khi trạng thái là FAILED');
    }

    rec.status = DriveExportStatus.PENDING;
    rec.error = null;
    await this.exportRepo.save(rec);

    this.triggerBackgroundRun(rec.id);
    return this.sanitizeForResponse(rec);
  }

  async updateShareMode(
    exportId: string,
    shareMode: DriveShareMode,
    user: { id: string; role?: Role },
  ) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException(
        'Chỉ quản trị viên mới được thay đổi quyền truy cập thư mục Drive',
      );
    }

    const rec = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!rec) throw new NotFoundException('Bản ghi xuất Drive không tồn tại');

    rec.share_mode = shareMode;
    if (rec.status === DriveExportStatus.DONE && rec.drive_folder_id && !rec.deleted_at) {
      if (shareMode === DriveShareMode.MEMBERS) {
        await this.driveClient.revokeAnyonePermission(rec.drive_folder_id);
      }
      const { sharedEmails, unsharedEmails } = await this.applySharing(
        rec,
        rec.drive_folder_id,
      );
      rec.shared_emails = sharedEmails;
      rec.unshared_emails = unsharedEmails;
    }

    const saved = await this.exportRepo.save(rec);
    return this.sanitizeForResponse(saved);
  }

  async extend(exportId: string, days: number, user: { id: string; role?: Role }) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException('Chỉ quản trị viên mới được gia hạn thời gian lưu Drive');
    }

    const rec = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!rec) throw new NotFoundException('Bản ghi xuất Drive không tồn tại');
    if (rec.deleted_at || rec.status === DriveExportStatus.EXPIRED) {
      throw new BadRequestException('Thư mục Drive đã bị xóa, không thể gia hạn');
    }

    const baseDate =
      rec.expires_at && rec.expires_at.getTime() > Date.now()
        ? rec.expires_at
        : new Date();
    rec.expires_at = addDays(baseDate, days);
    rec.reminded_at = null;
    const saved = await this.exportRepo.save(rec);
    return this.sanitizeForResponse(saved);
  }

  async run(exportId: string): Promise<void> {
    let rec = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!rec) return;

    rec.status = DriveExportStatus.UPLOADING;
    rec.attempts += 1;
    rec.error = null;
    rec = await this.exportRepo.save(rec);

    const mediaList = await this.listMediaEntries(rec);
    if (mediaList.length === 0) {
      throw new Error('Không tìm thấy file ảnh/video nào để tải lên Google Drive');
    }

    rec.total_files = mediaList.length;
    await this.exportRepo.save(rec);

    const rootId = await this.ensureRootFolder();
    let folderId = rec.drive_folder_id;
    let folderUrl = rec.drive_folder_url;

    if (folderId) {
      const existingParents = await this.driveClient
        .getParents(folderId)
        .catch(() => null);
      if (!existingParents) {
        folderId = null;
        folderUrl = null;
      }
    }

    if (!folderId) {
      const folderName = await this.buildFolderName(rec);
      const created = await this.driveClient.createFolder(folderName, rootId);
      folderId = created.id;
      folderUrl = created.url;
      rec.drive_folder_id = folderId;
      rec.drive_folder_url = folderUrl;
      await this.exportRepo.save(rec);
    }

    let uploadedCount = 0;
    let failedItemCount = 0;

    for (const media of mediaList) {
      let item = await this.itemRepo.findOne({
        where: { export_id: rec.id, photo_key: media.key },
      });

      if (item?.status === 'DONE' && item.drive_file_id) {
        uploadedCount += 1;
        continue;
      }

      if (!item) {
        item = this.itemRepo.create({
          export_id: rec.id,
          photo_key: media.key,
          file_name: media.fileName,
          mime_type: media.mimeType,
          status: 'PENDING',
        });
        await this.itemRepo.save(item);
      }

      try {
        const { stream, mimeType } = await this.storageService.getObjectStream(media.url);
        const driveFileId = await this.driveClient.uploadMedia(
          media.fileName,
          folderId,
          mimeType || media.mimeType,
          stream,
          media.key,
        );
        item.drive_file_id = driveFileId;
        item.status = 'DONE';
        item.error = null;
        await this.itemRepo.save(item);

        uploadedCount += 1;
        await this.exportRepo.update(rec.id, { uploaded_files: uploadedCount });
      } catch (itemErr: any) {
        const isAuthOrQuota = this.isFatalDriveError(itemErr);
        item.status = 'FAILED';
        item.error = String(itemErr?.message || itemErr);
        await this.itemRepo.save(item);

        if (isAuthOrQuota) {
          throw itemErr;
        }
        failedItemCount += 1;
        this.logger.warn(
          `Tải file ${media.fileName} lên Drive lỗi (export=${rec.id}): ${item.error}`,
        );
      }
    }

    if (uploadedCount === 0) {
      throw new Error('Không thể tải bất kỳ file nào lên Google Drive');
    }

    const { sharedEmails, unsharedEmails } = await this.applySharing(rec, folderId);

    const ttlDays = Number(this.cfg.get('DRIVE_TTL_DAYS') ?? 7);
    const expiresAt = addDays(new Date(), ttlDays);

    rec.status = DriveExportStatus.DONE;
    rec.uploaded_files = uploadedCount;
    rec.shared_emails = sharedEmails;
    rec.unshared_emails = unsharedEmails;
    rec.expires_at = expiresAt;
    rec.finished_at = new Date();
    rec.error =
      failedItemCount > 0 ? `Hoàn tất nhưng thiếu ${failedItemCount} file bị lỗi.` : null;
    await this.exportRepo.save(rec);

    await this.notifyAlbumReady(rec);
  }

  async cleanup(limit = 20) {
    const remindDays = Number(this.cfg.get('DRIVE_REMIND_BEFORE_DAYS') ?? 2);
    const remindThreshold = addDays(new Date(), remindDays);

    const soon = await this.exportRepo.find({
      where: {
        status: DriveExportStatus.DONE,
        deleted_at: IsNull(),
        reminded_at: IsNull(),
        expires_at: LessThanOrEqual(remindThreshold),
      },
      take: limit,
      order: { expires_at: 'ASC' },
    });

    let reminded = 0;
    for (const rec of soon) {
      if (rec.expires_at && rec.expires_at.getTime() <= Date.now()) continue;
      await this.notifyAlbumExpiring(rec);
      rec.reminded_at = new Date();
      await this.exportRepo.save(rec);
      reminded += 1;
    }

    const due = await this.exportRepo.find({
      where: {
        status: DriveExportStatus.DONE,
        deleted_at: IsNull(),
        expires_at: LessThan(new Date()),
      },
      take: limit,
      order: { expires_at: 'ASC' },
    });

    const rootSetting = await this.settingRepo.findOne({
      where: { key: DRIVE_ROOT_SETTING_KEY },
    });
    const rootId = rootSetting?.value;

    let deleted = 0;
    let failed = 0;

    for (const rec of due) {
      try {
        if (rec.drive_folder_id) {
          const parents = await this.driveClient
            .getParents(rec.drive_folder_id)
            .catch((e: any) => {
              const status = Number(e?.code ?? e?.response?.status);
              return status === 404 ? null : Promise.reject(e);
            });

          if (parents) {
            if (!rootId || !parents.includes(rootId)) {
              throw new Error(
                `Thư mục ${rec.drive_folder_id} không nằm trong thư mục gốc KH BOOTH, bỏ qua xóa để đảm bảo an toàn`,
              );
            }
            await this.driveClient.remove(rec.drive_folder_id);
          }
        }

        rec.status = DriveExportStatus.EXPIRED;
        rec.deleted_at = new Date();
        rec.error = null;
        await this.exportRepo.save(rec);
        deleted += 1;
      } catch (err: any) {
        failed += 1;
        const msg = String(err?.message || err);
        await this.exportRepo.update(rec.id, { error: msg });
        await this.notifyAdmins(
          `⚠️ Xóa album Drive quá hạn thất bại`,
          `Không thể xóa thư mục Drive của ${rec.source_type} (${rec.source_id}): ${msg}`,
          rec,
        );
      }
    }

    return { reminded, deleted, failed };
  }

  private async ensureRootFolder(): Promise<string> {
    const saved = await this.settingRepo.findOne({
      where: { key: DRIVE_ROOT_SETTING_KEY },
    });

    if (saved?.value) {
      const exists = await this.driveClient
        .getParents(saved.value)
        .then(() => true)
        .catch((e: any) => {
          const status = Number(e?.code ?? e?.response?.status);
          return status === 404 ? false : Promise.reject(e);
        });
      if (exists) return saved.value;
    }

    const folderName = this.cfg.get<string>('DRIVE_ROOT_FOLDER_NAME') || 'KH BOOTH';
    const folder = await this.driveClient.createFolder(folderName);
    await this.settingRepo.save({ key: DRIVE_ROOT_SETTING_KEY, value: folder.id });
    return folder.id;
  }

  private async buildFolderName(rec: DriveExport): Promise<string> {
    const dateStr = new Date().toISOString().slice(0, 10);
    if (rec.source_type === 'room') {
      const room = await this.roomRepo.findOne({ where: { id: rec.source_id } });
      const code = room?.room_code || rec.source_id.slice(0, 6).toUpperCase();
      return `KHBOOTH - ${code} - ${dateStr}`;
    }
    return `KHBOOTH - BOOKING-${rec.source_id.slice(0, 8).toUpperCase()} - ${dateStr}`;
  }

  private async listMediaEntries(rec: DriveExport): Promise<MediaEntry[]> {
    const publicUrl = (
      this.cfg.get<string>('r2.publicUrl') ||
      this.cfg.get<string>('R2_PUBLIC_URL') ||
      ''
    ).replace(/\/$/, '');

    const toKey = (fileUrl: string) =>
      publicUrl && fileUrl.startsWith(`${publicUrl}/`)
        ? fileUrl.slice(publicUrl.length + 1)
        : fileUrl;

    if (rec.source_type === 'room') {
      const room = await this.roomRepo.findOne({ where: { id: rec.source_id } });
      const code = room?.room_code || 'ROOM';
      const sessionResults = await this.sessionResultRepo.find({
        where: { room_id: rec.source_id, session_type: SessionType.GROUP },
        relations: { photo: true, recording: true, gif: true, account: true },
        order: { created_at: 'ASC' },
      });

      const entries: MediaEntry[] = [];
      const seenKeys = new Set<string>();

      let photoIdx = 0;
      for (const sr of sessionResults) {
        const photoUrl = sr.photo?.processed_file_url;
        if (photoUrl) {
          const key = toKey(photoUrl);
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            photoIdx += 1;
            const ext = extractExtFromUrl(photoUrl, 'png');
            const owner = sanitizeFilePart(sr.account?.username || 'member');
            entries.push({
              url: photoUrl,
              key,
              fileName: `${String(photoIdx).padStart(3, '0')}_${code}_${owner}.${ext}`,
              mimeType: mimeFromExt(ext),
            });
          }
        }
      }

      const recordingUrl = sessionResults.find((sr) => sr.recording?.file_url)?.recording
        ?.file_url;
      if (recordingUrl) {
        const key = toKey(recordingUrl);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const ext = extractExtFromUrl(recordingUrl, 'webm');
          entries.push({
            url: recordingUrl,
            key,
            fileName: `Video_Hau_Truong_${code}.${ext}`,
            mimeType: mimeFromExt(ext),
          });
        }
      }

      const gifUrl = sessionResults.find((sr) => sr.gif?.image_url)?.gif?.image_url;
      if (gifUrl) {
        const key = toKey(gifUrl);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const ext = extractExtFromUrl(gifUrl, 'gif');
          entries.push({
            url: gifUrl,
            key,
            fileName: `Anh_Dong_${code}.${ext}`,
            mimeType: mimeFromExt(ext),
          });
        }
      }

      return entries;
    }

    const booking = await this.bookingRepo.findOne({ where: { id: rec.source_id } });
    const bookingCode = `BK-${(booking?.id || rec.source_id).slice(0, 8).toUpperCase()}`;
    const sessionResults = await this.sessionResultRepo.find({
      where: { booking_id: rec.source_id },
      relations: { photo: true, recording: true, gif: true },
      order: { created_at: 'ASC' },
    });

    const entries: MediaEntry[] = [];
    const seenKeys = new Set<string>();
    let photoIdx = 0;
    let videoIdx = 0;
    let gifIdx = 0;

    for (const sr of sessionResults) {
      const photoUrl = sr.photo?.processed_file_url;
      if (photoUrl) {
        const key = toKey(photoUrl);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          photoIdx += 1;
          const ext = extractExtFromUrl(photoUrl, 'png');
          entries.push({
            url: photoUrl,
            key,
            fileName: `${String(photoIdx).padStart(3, '0')}_${bookingCode}_Photo.${ext}`,
            mimeType: mimeFromExt(ext),
          });
        }
      }

      const recordingUrl = sr.recording?.file_url;
      if (recordingUrl) {
        const key = toKey(recordingUrl);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          videoIdx += 1;
          const ext = extractExtFromUrl(recordingUrl, 'webm');
          entries.push({
            url: recordingUrl,
            key,
            fileName: `${String(videoIdx).padStart(3, '0')}_${bookingCode}_Video.${ext}`,
            mimeType: mimeFromExt(ext),
          });
        }
      }

      const gifUrl = sr.gif?.image_url;
      if (gifUrl) {
        const key = toKey(gifUrl);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          gifIdx += 1;
          const ext = extractExtFromUrl(gifUrl, 'gif');
          entries.push({
            url: gifUrl,
            key,
            fileName: `${String(gifIdx).padStart(3, '0')}_${bookingCode}_GIF.${ext}`,
            mimeType: mimeFromExt(ext),
          });
        }
      }
    }

    return entries;
  }

  private isGoogleCompatibleEmail(account?: Account | null, rawEmail?: string | null): boolean {
    const email = (rawEmail || account?.email || '').trim().toLowerCase();
    if (!email) return false;
    if (account?.authProvider === AuthProvider.GOOGLE) return true;
    return email.endsWith('@gmail.com') || email.endsWith('@googlemail.com');
  }

  private async applySharing(
    rec: DriveExport,
    folderId: string,
  ): Promise<{ sharedEmails: string[]; unsharedEmails: string[] }> {
    if (rec.share_mode === DriveShareMode.LINK) {
      await this.driveClient.shareAnyone(folderId);
      return { sharedEmails: [], unsharedEmails: [] };
    }

    const sharedEmails: string[] = [];
    const unsharedEmails: string[] = [];

    const shareNote =
      'Album ảnh kỷ niệm của bạn tại KH Booth đã sẵn sàng! Thư mục này sẽ tự động xóa sau 7 ngày, hãy tải ảnh và video về thiết bị của bạn.';

    if (rec.source_type === 'room') {
      const participants = await this.participantRepo.find({
        where: { room_id: rec.source_id },
        relations: { account: true },
      });

      const seen = new Set<string>();
      for (const p of participants) {
        const email = p.account?.email?.trim().toLowerCase();
        if (!email || seen.has(email)) continue;
        seen.add(email);

        if (!this.isGoogleCompatibleEmail(p.account, email)) {
          unsharedEmails.push(email);
          continue;
        }

        try {
          await this.driveClient.shareUser(folderId, email, true, shareNote);
          sharedEmails.push(email);
        } catch (err: any) {
          this.logger.warn(`Không thể cấp quyền Drive cho email ${email}: ${err?.message}`);
          unsharedEmails.push(email);
        }
      }
    } else {
      const booking = await this.bookingRepo.findOne({
        where: { id: rec.source_id },
        relations: { account: true },
      });
      const email = (booking?.email || booking?.account?.email || '').trim().toLowerCase();
      if (email) {
        if (this.isGoogleCompatibleEmail(booking?.account, email)) {
          try {
            await this.driveClient.shareUser(folderId, email, true, shareNote);
            sharedEmails.push(email);
          } catch {
            unsharedEmails.push(email);
          }
        } else {
          unsharedEmails.push(email);
        }
      }

      // Nếu không cấp quyền được qua email Google (vd: Yahoo/Outlook/domain riêng) -> tự mở link xem để khách mở được ngay
      if (sharedEmails.length === 0) {
        await this.driveClient.shareAnyone(folderId);
        rec.share_mode = DriveShareMode.LINK;
      }
    }

    return { sharedEmails, unsharedEmails };
  }

  private isFatalDriveError(err: any): boolean {
    const rawMsg = JSON.stringify(err?.response?.data || err?.message || '');
    return (
      rawMsg.includes('invalid_grant') ||
      rawMsg.includes('storageQuotaExceeded') ||
      Number(err?.code ?? err?.response?.status) === 401
    );
  }

  private async markFailed(exportId: string, err: any) {
    const rawDetail = String(
      err?.response?.data?.error_description ||
        err?.response?.data?.error?.message ||
        err?.message ||
        err,
    );
    this.logger.error(`Drive export ${exportId} thất bại: ${rawDetail}`, err?.stack);

    const rec = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!rec) return;

    rec.status = DriveExportStatus.FAILED;
    rec.error = rawDetail;
    await this.exportRepo.save(rec);

    if (rec.source_type === 'room') {
      const room = await this.roomRepo.findOne({ where: { id: rec.source_id } });
      if (room) {
        await this.notificationsService
          .create({
            recipient_account_id: room.host_account_id,
            actor_account_id: null,
            type: NotificationType.ALBUM_FAILED,
            title: `⚠️ Lưu album nhóm #${room.room_code} lên Google Drive thất bại`,
            message:
              'Không thể đồng bộ lên Google Drive lúc này. Bạn có thể bấm Thử lại hoặc tải ảnh trực tiếp trên website.',
            entity_type: 'room_album',
            entity_id: room.id,
            action_url: `/group/${room.room_code}/album`,
          })
          .catch(() => {});
      }
    }

    await this.notifyAdmins(
      `⚠️ Lỗi đẩy album lên Google Drive`,
      `Nguồn ${rec.source_type} (${rec.source_id}) thất bại: ${rawDetail}`,
      rec,
    );
  }

  private async notifyAlbumReady(rec: DriveExport) {
    const frontendUrl = (
      this.cfg.get<string>('app.frontendUrl') || 'http://localhost:5173'
    ).replace(/\/$/, '');
    const expiresAt = rec.expires_at || addDays(new Date(), 7);
    const expireDateStr = expiresAt.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

    if (rec.source_type === 'room') {
      const room = await this.roomRepo.findOne({ where: { id: rec.source_id } });
      if (!room) return;

      const participants = await this.participantRepo.find({
        where: { room_id: room.id },
        relations: { account: true },
      });

      const sessionResults = await this.sessionResultRepo.find({
        where: { room_id: room.id, session_type: SessionType.GROUP },
        relations: { photo: true, recording: true, gif: true, account: true },
        order: { created_at: 'ASC' },
      });
      const photoPreviews = sessionResults
        .filter((r) => !!r.photo?.processed_file_url)
        .map((r, idx) => ({
          url: r.photo.processed_file_url!,
          label: `Ảnh #${String(idx + 1).padStart(2, '0')} — ${r.account?.username || 'Thành viên'}`,
        }));
      const photoCount = photoPreviews.length;
      const videoUrl =
        sessionResults.find((r) => !!r.recording?.file_url)?.recording?.file_url || null;
      const gifUrl =
        sessionResults.find((r) => !!r.gif?.image_url)?.gif?.image_url || null;
      const hasVideo = Boolean(videoUrl);
      const hasGif = Boolean(gifUrl);
      const webAlbumUrl = `${frontendUrl}/group/${room.room_code}/album`;

      const emailedSet = new Set<string>();
      for (const p of participants) {
        if (!p.account_id) continue;

        await this.notificationsService
          .create({
            recipient_account_id: p.account_id,
            actor_account_id: room.host_account_id,
            type: NotificationType.ALBUM_READY,
            title: `📁 Album Google Drive phòng #${room.room_code} đã sẵn sàng!`,
            message: `Toàn bộ ${rec.uploaded_files} file đã được lưu lên Google Drive (tự động xóa sau 7 ngày vào ${expireDateStr}). Kiểm tra Gmail hoặc bấm vào đây để mở ngay!`,
            entity_type: 'room_album',
            entity_id: room.id,
            action_url: `/group/${room.room_code}/album`,
          })
          .catch((e) =>
            this.logger.warn(`Không thể tạo notification ALBUM_READY: ${e?.message}`),
          );

        const email = p.account?.email?.trim().toLowerCase();
        if (email && !emailedSet.has(email)) {
          emailedSet.add(email);
          this.mailService
            .sendAlbumReadyEmail({
              toEmail: email,
              recipientName: p.account?.username || 'Bạn',
              roomCode: room.room_code,
              albumUrl: webAlbumUrl,
              driveFolderUrl: rec.drive_folder_url,
              expiresAt,
              photoCount: photoCount || rec.uploaded_files,
              hasVideo,
              hasGif,
              photoPreviews,
              videoUrl,
              gifUrl,
            })
            .catch((e) =>
              this.logger.error(`Lỗi gửi mail Drive album cho ${email}: ${e?.message}`),
            );
        }
      }
    } else {
      const booking = await this.bookingRepo.findOne({
        where: { id: rec.source_id },
        relations: { account: true },
      });
      if (!booking) return;
      const code = `BK-${booking.id.slice(0, 8).toUpperCase()}`;
      const sessionResults = await this.sessionResultRepo.find({
        where: { booking_id: booking.id },
        relations: { photo: true, recording: true, gif: true },
        order: { created_at: 'ASC' },
      });
      const photoPreviews = sessionResults
        .filter((r) => !!r.photo?.processed_file_url)
        .map((r, idx) => ({
          url: r.photo.processed_file_url!,
          label: `Ảnh #${String(idx + 1).padStart(2, '0')} — ${booking.event_type}`,
        }));
      const videoUrl =
        sessionResults.find((r) => !!r.recording?.file_url)?.recording?.file_url || null;
      const gifUrl =
        sessionResults.find((r) => !!r.gif?.image_url)?.gif?.image_url || null;
      const hasVideo = Boolean(videoUrl);
      const hasGif = Boolean(gifUrl);

      if (booking.account_id) {
        await this.notificationsService
          .create({
            recipient_account_id: booking.account_id,
            actor_account_id: null,
            type: NotificationType.ALBUM_READY,
            title: `📁 Album Google Drive sự kiện ${code} đã sẵn sàng!`,
            message: `Toàn bộ ${rec.uploaded_files} file ảnh/video sự kiện đã được tải lên Google Drive (lưu trữ đến ${expireDateStr}).`,
            entity_type: 'booking_album',
            entity_id: booking.id,
            action_url: '/my-bookings',
          })
          .catch((e) =>
            this.logger.warn(`Không thể tạo notification ALBUM_READY cho booking: ${e?.message}`),
          );
      }

      const targetEmail = (booking.email || booking.account?.email || '').trim().toLowerCase();
      if (targetEmail) {
        this.mailService
          .sendAlbumReadyEmail({
            toEmail: targetEmail,
            recipientName: booking.contact_name || booking.account?.username || 'Quý khách',
            roomCode: code,
            sourceType: 'booking',
            eventName: booking.event_type,
            albumUrl: `${frontendUrl}/my-bookings`,
            driveFolderUrl: rec.drive_folder_url,
            expiresAt,
            photoCount: photoPreviews.length || rec.uploaded_files,
            hasVideo,
            hasGif,
            photoPreviews,
            videoUrl,
            gifUrl,
          })
          .catch((e) =>
            this.logger.error(`Lỗi gửi mail booking Drive album cho ${targetEmail}: ${e?.message}`),
          );
      }
    }
  }

  private async notifyAlbumExpiring(rec: DriveExport) {
    const frontendUrl = (
      this.cfg.get<string>('app.frontendUrl') || 'http://localhost:5173'
    ).replace(/\/$/, '');
    const expiresAt = rec.expires_at || addDays(new Date(), 2);

    if (rec.source_type === 'room') {
      const room = await this.roomRepo.findOne({ where: { id: rec.source_id } });
      if (!room) return;
      const participants = await this.participantRepo.find({
        where: { room_id: room.id },
        relations: { account: true },
      });
      const webAlbumUrl = `${frontendUrl}/group/${room.room_code}/album`;
      const emailedSet = new Set<string>();

      for (const p of participants) {
        if (!p.account_id) continue;
        await this.notificationsService
          .create({
            recipient_account_id: p.account_id,
            actor_account_id: null,
            type: NotificationType.ALBUM_EXPIRING,
            title: `⏳ Album Google Drive #${room.room_code} sắp tự động xóa sau 2 ngày`,
            message:
              'Thư mục ảnh nhóm trên Google Drive sẽ bị xóa sau 2 ngày nữa. Hãy tải ảnh và video về máy ngay!',
            entity_type: 'room_album',
            entity_id: room.id,
            action_url: `/group/${room.room_code}/album`,
          })
          .catch(() => {});

        const email = p.account?.email?.trim().toLowerCase();
        if (email && !emailedSet.has(email)) {
          emailedSet.add(email);
          this.mailService
            .sendAlbumExpiringEmail({
              toEmail: email,
              recipientName: p.account?.username || 'Bạn',
              roomCode: room.room_code,
              albumUrl: webAlbumUrl,
              driveFolderUrl: rec.drive_folder_url,
              expiresAt,
            })
            .catch((e) =>
              this.logger.error(`Lỗi gửi mail nhắc hạn cho ${email}: ${e?.message}`),
            );
        }
      }
    }
  }

  private async notifyAdmins(title: string, message: string, rec: DriveExport) {
    try {
      const admins = await this.accountRepo.find({
        where: { role: In([Role.ADMIN]), isActive: true },
      });
      for (const admin of admins) {
        if (!admin.id) continue;
        await this.notificationsService
          .create({
            recipient_account_id: admin.id,
            actor_account_id: null,
            type: NotificationType.ALBUM_FAILED,
            title,
            message,
            entity_type: rec.source_type,
            entity_id: rec.source_id,
            action_url: null,
          })
          .catch(() => {});
      }
    } catch {}
  }

  private async assertCanViewSource(
    sourceType: DriveExportSourceType,
    sourceId: string,
    user: { id: string; role?: Role },
  ) {
    if (user.role === Role.ADMIN) return;

    if (sourceType === 'room') {
      const participant = await this.participantRepo.findOne({
        where: { room_id: sourceId, account_id: user.id },
      });
      if (!participant) {
        throw new ForbiddenException('Bạn không thuộc phòng chụp nhóm này');
      }
      return;
    }

    const booking = await this.bookingRepo.findOne({ where: { id: sourceId } });
    if (!booking) throw new NotFoundException('Không tìm thấy booking');
    if (booking.account_id !== user.id) {
      throw new ForbiddenException('Bạn không có quyền xem album của booking này');
    }
  }

  private async assertCanManageSource(
    sourceType: DriveExportSourceType,
    sourceId: string,
    user: { id: string; role?: Role },
  ) {
    if (user.role === Role.ADMIN) return;

    if (sourceType === 'room') {
      const room = await this.roomRepo.findOne({ where: { id: sourceId } });
      if (!room) throw new NotFoundException('Phòng chụp không tồn tại');
      if (room.host_account_id !== user.id) {
        throw new ForbiddenException('Chỉ trưởng phòng mới có quyền thực hiện thao tác này');
      }
      return;
    }

    throw new ForbiddenException('Chỉ quản trị viên mới được xuất album cho booking');
  }

  async listForAdmin(
    query: AdminQueryDriveExportsDto,
    user: { id: string; role?: Role },
  ) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException('Chỉ quản trị viên mới có quyền truy cập trang quản lý thư mục Drive');
    }

    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 20)));

    const allRecords = await this.exportRepo.find({
      relations: { requester: true },
      order: { created_at: 'DESC' },
    });

    const roomIds = Array.from(
      new Set(allRecords.filter((r) => r.source_type === 'room').map((r) => r.source_id)),
    );
    const bookingIds = Array.from(
      new Set(allRecords.filter((r) => r.source_type === 'booking').map((r) => r.source_id)),
    );

    const [rooms, bookings, rootSetting] = await Promise.all([
      roomIds.length > 0 ? this.roomRepo.find({ where: { id: In(roomIds) } }) : Promise.resolve([]),
      bookingIds.length > 0
        ? this.bookingRepo.find({ where: { id: In(bookingIds) } })
        : Promise.resolve([]),
      this.settingRepo.findOne({ where: { key: DRIVE_ROOT_SETTING_KEY } }),
    ]);

    const roomMap = new Map(rooms.map((r) => [r.id, r]));
    const bookingMap = new Map(bookings.map((b) => [b.id, b]));

    const now = Date.now();
    const soonThreshold = addDays(
      new Date(),
      Number(this.cfg.get('DRIVE_REMIND_BEFORE_DAYS') ?? 2),
    ).getTime();

    const stats = {
      total: allRecords.length,
      active: 0,
      uploading: 0,
      expiringSoon: 0,
      failed: 0,
      expired: 0,
      totalUploadedFiles: 0,
    };

    const enriched = allRecords.map((rec) => {
      const room = rec.source_type === 'room' ? roomMap.get(rec.source_id) : undefined;
      const booking = rec.source_type === 'booking' ? bookingMap.get(rec.source_id) : undefined;

      if (rec.status === DriveExportStatus.DONE && !rec.deleted_at) {
        stats.active += 1;
        stats.totalUploadedFiles += rec.uploaded_files || 0;
        if (rec.expires_at && rec.expires_at.getTime() <= soonThreshold && rec.expires_at.getTime() > now) {
          stats.expiringSoon += 1;
        }
      } else if (
        rec.status === DriveExportStatus.PENDING ||
        rec.status === DriveExportStatus.UPLOADING
      ) {
        stats.uploading += 1;
      } else if (rec.status === DriveExportStatus.FAILED) {
        stats.failed += 1;
      } else if (rec.status === DriveExportStatus.EXPIRED || rec.deleted_at) {
        stats.expired += 1;
      }

      const sourceCode =
        rec.source_type === 'room'
          ? room?.room_code || rec.source_id.slice(0, 6).toUpperCase()
          : `BK-${rec.source_id.slice(0, 8).toUpperCase()}`;
      const sourceLabel =
        rec.source_type === 'room'
          ? room?.name || `Phòng #${sourceCode}`
          : booking?.event_type
            ? `${booking.event_type} — ${booking.contact_name}`
            : `Booking ${sourceCode}`;

      return {
        ...this.sanitizeForResponse(rec),
        driveFolderId: rec.drive_folder_id,
        rawDriveFolderUrl: rec.drive_folder_url,
        remindedAt: rec.reminded_at,
        sourceCode,
        sourceLabel,
        requester: rec.requester
          ? {
              id: rec.requester.id,
              username: rec.requester.username,
              email: rec.requester.email,
            }
          : null,
      };
    });

    const q = (query.search || '').trim().toLowerCase();
    const filtered = enriched.filter((item) => {
      if (query.status && item.status !== query.status) return false;
      if (query.sourceType && item.sourceType !== query.sourceType) return false;
      if (query.shareMode && item.shareMode !== query.shareMode) return false;
      if (q) {
        const haystack = [
          item.sourceCode,
          item.sourceLabel,
          item.driveFolderId,
          item.requester?.username,
          item.requester?.email,
          ...(item.sharedEmails || []),
          ...(item.unsharedEmails || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const total = filtered.length;
    const data = filtered.slice((page - 1) * limit, page * limit);
    const rootFolderId = rootSetting?.value || null;
    const rootFolderName = this.cfg.get<string>('DRIVE_ROOT_FOLDER_NAME') || 'KH BOOTH';

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      stats,
      rootFolder: {
        id: rootFolderId,
        name: rootFolderName,
        url: rootFolderId ? `https://drive.google.com/drive/folders/${rootFolderId}` : null,
      },
    };
  }

  async deleteFolderEarlyByAdmin(
    exportId: string,
    user: { id: string; role?: Role },
  ) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException('Chỉ quản trị viên mới có quyền xóa thư mục Google Drive');
    }

    const rec = await this.exportRepo.findOne({ where: { id: exportId } });
    if (!rec) throw new NotFoundException('Bản ghi xuất Drive không tồn tại');
    if (rec.deleted_at && rec.status === DriveExportStatus.EXPIRED) {
      return this.sanitizeForResponse(rec);
    }

    if (rec.drive_folder_id) {
      const rootSetting = await this.settingRepo.findOne({
        where: { key: DRIVE_ROOT_SETTING_KEY },
      });
      const rootId = rootSetting?.value;

      const parents = await this.driveClient
        .getParents(rec.drive_folder_id)
        .catch((e: any) => {
          const status = Number(e?.code ?? e?.response?.status);
          return status === 404 ? null : Promise.reject(e);
        });

      if (parents) {
        if (!rootId || !parents.includes(rootId)) {
          throw new BadRequestException(
            'Thư mục không nằm trong thư mục gốc KH BOOTH nên bị chặn xóa để bảo vệ dữ liệu',
          );
        }
        await this.driveClient.remove(rec.drive_folder_id);
      }
    }

    rec.status = DriveExportStatus.EXPIRED;
    rec.deleted_at = new Date();
    rec.error = null;
    const saved = await this.exportRepo.save(rec);
    return this.sanitizeForResponse(saved);
  }

  async runCleanupByAdmin(user: { id: string; role?: Role }) {
    if (user.role !== Role.ADMIN) {
      throw new ForbiddenException('Chỉ quản trị viên mới có quyền chạy tác vụ dọn dẹp');
    }
    return this.cleanup(50);
  }

  sanitizeForResponse(rec: DriveExport) {
    const isDoneAndAvailable =
      rec.status === DriveExportStatus.DONE && !rec.deleted_at;
    return {
      id: rec.id,
      sourceType: rec.source_type,
      sourceId: rec.source_id,
      status: rec.status,
      shareMode: rec.share_mode,
      sharedEmails: rec.shared_emails ?? [],
      unsharedEmails: rec.unshared_emails ?? [],
      driveFolderUrl: isDoneAndAvailable ? rec.drive_folder_url : null,
      totalFiles: rec.total_files,
      uploadedFiles: rec.uploaded_files,
      error: rec.error,
      attempts: rec.attempts,
      expiresAt: rec.expires_at,
      deletedAt: rec.deleted_at,
      createdAt: rec.created_at,
      finishedAt: rec.finished_at,
    };
  }
}
