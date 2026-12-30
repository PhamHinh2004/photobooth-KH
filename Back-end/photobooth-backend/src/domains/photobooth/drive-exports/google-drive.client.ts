import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { auth, drive as googleDrive, drive_v3 } from '@googleapis/drive';
import { Readable } from 'stream';

export async function withBackoff<T>(fn: () => Promise<T>, max = 5): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      return await fn();
    } catch (e: any) {
      const status = Number(e?.code ?? e?.response?.status);
      const reason =
        e?.errors?.[0]?.reason ?? e?.response?.data?.error?.errors?.[0]?.reason;
      const retryable =
        status === 429 ||
        (status >= 500 && status < 600) ||
        (status === 403 &&
          ['userRateLimitExceeded', 'rateLimitExceeded'].includes(reason));
      if (!retryable || n >= max) throw e;
      const delay = Math.min(2 ** n * 1000 + Math.random() * 1000, 32000);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

@Injectable()
export class GoogleDriveClient {
  private drive: drive_v3.Drive | null = null;

  constructor(private readonly cfg: ConfigService) {}

  private getDrive(): drive_v3.Drive {
    if (this.drive) return this.drive;

    const clientId =
      this.cfg.get<string>('GOOGLE_DRIVE_CLIENT_ID') ||
      this.cfg.get<string>('GOOGLE_CLIENT_ID');
    const clientSecret =
      this.cfg.get<string>('GOOGLE_DRIVE_CLIENT_SECRET') ||
      this.cfg.get<string>('GOOGLE_CLIENT_SECRET');
    const redirectUri =
      this.cfg.get<string>('GOOGLE_DRIVE_REDIRECT_URI') ||
      this.cfg.get<string>('GOOGLE_REDIRECT_URI') ||
      'http://localhost:3456/oauth2callback';
    const refreshToken =
      this.cfg.get<string>('GOOGLE_DRIVE_REFRESH_TOKEN') ||
      this.cfg.get<string>('GOOGLE_REFRESH_TOKEN');

    if (!clientId || !clientSecret || !refreshToken) {
      throw new Error(
        'Google Drive OAuth chưa được cấu hình đầy đủ (thiếu GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN)',
      );
    }

    const oauth = new auth.OAuth2(clientId, clientSecret, redirectUri);
    oauth.setCredentials({ refresh_token: refreshToken });
    this.drive = googleDrive({ version: 'v3', auth: oauth });
    return this.drive;
  }

  async createFolder(name: string, parentId?: string): Promise<{ id: string; url: string }> {
    const drive = this.getDrive();
    const res = await withBackoff(() =>
      drive.files.create({
        requestBody: {
          name,
          mimeType: 'application/vnd.google-apps.folder',
          parents: parentId ? [parentId] : undefined,
        },
        fields: 'id, webViewLink',
      }),
    );
    return {
      id: res.data.id!,
      url: res.data.webViewLink || `https://drive.google.com/drive/folders/${res.data.id}`,
    };
  }

  async uploadMedia(
    name: string,
    parentId: string,
    mimeType: string,
    body: Readable,
    photoKey: string,
  ): Promise<string> {
    const drive = this.getDrive();
    const res = await withBackoff(() =>
      drive.files.create({
        requestBody: {
          name,
          parents: [parentId],
          appProperties: { photoKey: photoKey.slice(0, 110) },
        },
        media: { mimeType, body },
        fields: 'id',
      }),
    );
    return res.data.id!;
  }

  async shareAnyone(fileId: string): Promise<void> {
    const drive = this.getDrive();
    await withBackoff(() =>
      drive.permissions.create({
        fileId,
        requestBody: { type: 'anyone', role: 'reader' },
      }),
    );
  }

  async shareUser(
    fileId: string,
    emailAddress: string,
    notify = true,
    emailMessage?: string,
  ): Promise<void> {
    const drive = this.getDrive();
    await withBackoff(() =>
      drive.permissions.create({
        fileId,
        sendNotificationEmail: notify,
        emailMessage: notify && emailMessage ? emailMessage : undefined,
        requestBody: { type: 'user', role: 'reader', emailAddress },
      }),
    );
  }

  async revokeAnyonePermission(fileId: string): Promise<void> {
    const drive = this.getDrive();
    const perms = await withBackoff(() =>
      drive.permissions.list({
        fileId,
        fields: 'permissions(id, type)',
      }),
    );
    for (const perm of perms.data.permissions ?? []) {
      if (perm.type === 'anyone' && perm.id) {
        await withBackoff(() =>
          drive.permissions.delete({ fileId, permissionId: perm.id! }),
        ).catch(() => {});
      }
    }
  }

  async getParents(fileId: string): Promise<string[]> {
    const drive = this.getDrive();
    const res = await withBackoff(() =>
      drive.files.get({ fileId, fields: 'id, parents' }),
    );
    return res.data.parents ?? [];
  }

  async remove(fileId: string): Promise<void> {
    const drive = this.getDrive();
    await withBackoff(() => drive.files.delete({ fileId }));
  }
}
