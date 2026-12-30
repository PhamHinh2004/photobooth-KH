import { Injectable, Inject, BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import { S3_CLIENT } from '../../core/config/s3.config';

@Injectable()
export class StorageService {
  constructor(
    @Inject(S3_CLIENT) private readonly s3Client: S3Client,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Tải buffer của file từ Cloudflare R2
   */
  async getFileBuffer(fileUrl: string): Promise<Buffer> {
    if (!fileUrl) {
      throw new BadRequestException('File URL cannot be empty');
    }

    const bucket =
      this.configService.get<string>('r2.bucket') ||
      this.configService.get<string>('R2_BUCKET');
    const publicUrl =
      this.configService.get<string>('r2.publicUrl') ||
      this.configService.get<string>('R2_PUBLIC_URL');

    const formattedPublicUrl = publicUrl?.endsWith('/')
      ? publicUrl.slice(0, -1)
      : publicUrl;

    const key = formattedPublicUrl
      ? fileUrl.replace(`${formattedPublicUrl}/`, '')
      : fileUrl;

    try {
      const response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );

      if (!response.Body) {
        throw new Error('No body returned from S3 GetObject');
      }

      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (error) {
      // Fallback nếu fetch qua HTTP public URL
      try {
        const fetchRes = await fetch(fileUrl);
        if (fetchRes.ok) {
          const ab = await fetchRes.arrayBuffer();
          return Buffer.from(ab);
        }
      } catch {}
      throw new InternalServerErrorException(
        `Failed to fetch file from storage: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Đọc luồng (Readable stream) trực tiếp từ Cloudflare R2 để đẩy sang Google Drive không tốn RAM
   */
  async getObjectStream(fileUrl: string): Promise<{ stream: Readable; key: string; mimeType: string; ext: string }> {
    if (!fileUrl) {
      throw new BadRequestException('File URL cannot be empty');
    }

    const bucket =
      this.configService.get<string>('r2.bucket') ||
      this.configService.get<string>('R2_BUCKET');
    const publicUrl =
      this.configService.get<string>('r2.publicUrl') ||
      this.configService.get<string>('R2_PUBLIC_URL');

    const formattedPublicUrl = publicUrl?.endsWith('/')
      ? publicUrl.slice(0, -1)
      : publicUrl;

    const key = formattedPublicUrl && fileUrl.startsWith(`${formattedPublicUrl}/`)
      ? fileUrl.slice(formattedPublicUrl.length + 1)
      : fileUrl;

    const cleanPath = key.split('?')[0];
    const dotIdx = cleanPath.lastIndexOf('.');
    const ext = dotIdx >= 0 ? cleanPath.slice(dotIdx + 1).toLowerCase() : 'png';
    const mimeType = this.resolveContentType(ext);

    try {
      const response = await this.s3Client.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );

      if (!response.Body) {
        throw new Error('No body returned from S3 GetObject');
      }

      const body = response.Body as unknown;
      const stream =
        body instanceof Readable
          ? body
          : Readable.fromWeb(body as import('stream/web').ReadableStream);

      return {
        stream,
        key,
        mimeType: response.ContentType || mimeType,
        ext,
      };
    } catch (error) {
      try {
        const fetchRes = await fetch(fileUrl);
        if (fetchRes.ok && fetchRes.body) {
          return {
            stream: Readable.fromWeb(fetchRes.body as import('stream/web').ReadableStream),
            key,
            mimeType: fetchRes.headers.get('content-type') || mimeType,
            ext,
          };
        }
      } catch {}
      throw new InternalServerErrorException(
        `Failed to open object stream from storage: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Upload file lên Cloudflare R2, trả về public URL
   * @param folder Thư mục phân loại (vd: "photos", "frames", "assets", customerId)
   * @param file Buffer nội dung file
   * @param ext Phần mở rộng file (không bao gồm dấu dot, vd: "png", "jpg", "mp4")
   */
  async uploadFile(folder: string, file: Buffer, ext: string): Promise<string> {
    if (!file || file.length === 0) {
      throw new BadRequestException('File buffer cannot be empty');
    }

    const cleanExt = ext.startsWith('.') ? ext.slice(1) : ext;
    const key = `${folder}/${randomUUID()}.${cleanExt}`;
    const bucket =
      this.configService.get<string>('r2.bucket') ||
      this.configService.get<string>('R2_BUCKET');
    const publicUrl =
      this.configService.get<string>('r2.publicUrl') ||
      this.configService.get<string>('R2_PUBLIC_URL');

    try {
      await this.s3Client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: file,
          ContentType: this.resolveContentType(cleanExt),
        }),
      );

      const formattedPublicUrl = publicUrl?.endsWith('/')
        ? publicUrl.slice(0, -1)
        : publicUrl;

      return `${formattedPublicUrl}/${key}`;
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to upload file to Cloudflare R2: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Xóa file khỏi R2 dựa trên public URL đã lưu
   * @param fileUrl URL công khai của file
   */
  async deleteFile(fileUrl: string): Promise<void> {
    if (!fileUrl) return;

    const bucket =
      this.configService.get<string>('r2.bucket') ||
      this.configService.get<string>('R2_BUCKET');
    const publicUrl =
      this.configService.get<string>('r2.publicUrl') ||
      this.configService.get<string>('R2_PUBLIC_URL');

    const formattedPublicUrl = publicUrl?.endsWith('/')
      ? publicUrl.slice(0, -1)
      : publicUrl;

    const key = formattedPublicUrl
      ? fileUrl.replace(`${formattedPublicUrl}/`, '')
      : fileUrl;

    try {
      await this.s3Client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
    } catch (error) {
      throw new InternalServerErrorException(
        `Failed to delete file from Cloudflare R2: ${(error as Error).message}`,
      );
    }

  }

  isPublicUrlInFolder(fileUrl: string, folder: string): boolean {
    const publicUrl =
      this.configService.get<string>('r2.publicUrl') ||
      this.configService.get<string>('R2_PUBLIC_URL');
    if (!publicUrl) return false;

    const normalizedPublicUrl = publicUrl.endsWith('/')
      ? publicUrl.slice(0, -1)
      : publicUrl;
    try {
      const file = new URL(fileUrl);
      const base = new URL(normalizedPublicUrl);
      return file.origin === base.origin &&
        file.pathname.startsWith(`${base.pathname.replace(/\/$/, '')}/${folder}/`);
    } catch {
      return false;
    }
  }

  private resolveContentType(ext: string): string {
    const map: Record<string, string> = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      gif: 'image/gif',
      mp4: 'video/mp4',
      webm: 'video/webm',
      pdf: 'application/pdf',
    };
    return map[ext.toLowerCase()] ?? 'application/octet-stream';
  }
}
