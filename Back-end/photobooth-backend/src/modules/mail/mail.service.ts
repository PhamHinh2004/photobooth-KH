import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface AlbumPhotoPreviewItem {
  url: string;
  label: string;
}

export interface SendAlbumReadyEmailOptions {
  toEmail: string;
  recipientName: string;
  roomCode: string;
  sourceType?: 'room' | 'booking';
  eventName?: string;
  albumUrl: string;
  driveFolderUrl?: string | null;
  expiresAt: Date;
  photoCount: number;
  hasVideo: boolean;
  hasGif: boolean;
  photoPreviews?: AlbumPhotoPreviewItem[];
  videoUrl?: string | null;
  gifUrl?: string | null;
}

export interface SendAlbumExpiringEmailOptions {
  toEmail: string;
  recipientName: string;
  roomCode: string;
  albumUrl: string;
  driveFolderUrl?: string | null;
  expiresAt: Date;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly configService: ConfigService) {
    this.initTransporter();
  }

  private initTransporter() {
    const mail = this.configService.get('mail');
    if (!mail?.user || !mail?.password) {
      this.logger.warn(
        'Chưa cấu hình MAIL_USER hoặc MAIL_PASSWORD, MailService sẽ không thể gửi email.',
      );
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: mail.host ?? 'smtp.gmail.com',
      port: mail.port ?? 465,
      secure: mail.secure !== false,
      auth: {
        user: mail.user,
        pass: mail.password,
      },
    });
  }

  async sendAlbumReadyEmail(
    options: SendAlbumReadyEmailOptions,
  ): Promise<void> {
    if (!this.transporter) {
      this.initTransporter();
      if (!this.transporter) {
        this.logger.error(
          'Không thể gửi mail vì Transporter chưa được khởi tạo',
        );
        return;
      }
    }

    const mail = this.configService.get('mail');
    const from = mail?.from || `KH Booth <${mail?.user}>`;
    const expireDateStr = options.expiresAt.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const recipientName = escapeHtml(options.recipientName);
    const roomCode = escapeHtml(options.roomCode);
    const primaryUrl = escapeHtml(options.driveFolderUrl || options.albumUrl);
    const fallbackWebUrl = options.driveFolderUrl ? escapeHtml(options.albumUrl) : null;
    const primaryCtaLabel = options.driveFolderUrl
      ? 'Mở thư mục Google Drive'
      : 'Mở album và tải ảnh';
    const isBooking = options.sourceType === 'booking';
    const safeEventName = options.eventName ? escapeHtml(options.eventName) : 'sự kiện của bạn';

    const subject = isBooking
      ? `Album sự kiện ${options.eventName || ''} đã sẵn sàng | KH Booth #${options.roomCode}`.replace(/\s+/g, ' ').trim()
      : `Kỷ niệm nhóm của bạn đã sẵn sàng | KH Booth #${options.roomCode}`;
    const mediaRows = [
      `<tr><td width="32" style="padding:7px 0;font-size:17px;vertical-align:top;">📸</td><td style="padding:7px 0;color:#334155;font-size:14px;line-height:21px;"><strong style="color:#172033;">${options.photoCount}</strong> ảnh kỷ niệm đã hoàn thiện</td></tr>`,
      ...(options.hasVideo
        ? [
            `<tr><td width="32" style="padding:7px 0;font-size:17px;vertical-align:top;">🎥</td><td style="padding:7px 0;color:#334155;font-size:14px;line-height:21px;"><strong style="color:#172033;">1</strong> video hậu trường${options.videoUrl ? ` — <a href="${escapeHtml(options.videoUrl)}" target="_blank" style="color:#7045d8;font-weight:bold;text-decoration:underline;">Tải video</a>` : ''}</td></tr>`,
          ]
        : []),
      ...(options.hasGif
        ? [
            `<tr><td width="32" style="padding:7px 0;font-size:17px;vertical-align:top;">✨</td><td style="padding:7px 0;color:#334155;font-size:14px;line-height:21px;"><strong style="color:#172033;">1</strong> ảnh động GIF${options.gifUrl ? ` — <a href="${escapeHtml(options.gifUrl)}" target="_blank" style="color:#7045d8;font-weight:bold;text-decoration:underline;">Xem & tải GIF</a>` : ''}</td></tr>`,
          ]
        : []),
    ].join('');

    const previews = (options.photoPreviews ?? []).slice(0, 8);
    const previewPairs: Array<[AlbumPhotoPreviewItem, AlbumPhotoPreviewItem | undefined]> = [];
    for (let idx = 0; idx < previews.length; idx += 2) {
      previewPairs.push([previews[idx], previews[idx + 1]]);
    }

    const renderPreviewCell = (item?: AlbumPhotoPreviewItem) => {
      if (!item) {
        return '<td width="50%" style="padding:6px;"></td>';
      }
      const safeUrl = escapeHtml(item.url);
      const safeLabel = escapeHtml(item.label);
      return `
        <td width="50%" valign="top" style="padding:6px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
            <tr>
              <td align="center" style="background-color:#f8fafc;padding:8px;">
                <a href="${safeUrl}" target="_blank" style="text-decoration:none;display:block;">
                  <img src="${safeUrl}" alt="${safeLabel}" width="230" style="display:block;width:100%;max-width:230px;height:auto;border-radius:8px;border:0;" />
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 10px 10px;text-align:center;">
                <p style="margin:0 0 6px;color:#334155;font-size:12px;font-weight:bold;line-height:17px;">${safeLabel}</p>
                <a href="${safeUrl}" target="_blank" style="display:inline-block;padding:5px 12px;background-color:#f3e8ff;color:#6d28d9;border-radius:999px;font-size:11px;font-weight:bold;text-decoration:none;">
                  Tải ảnh này
                </a>
              </td>
            </tr>
          </table>
        </td>
      `;
    };

    const photoGallerySection =
      previewPairs.length > 0
        ? `
          <tr>
            <td style="padding:18px 30px 0;">
              <p style="margin:0 0 8px;color:#20283a;font-size:14px;line-height:20px;font-weight:bold;">
                Các ảnh của bạn trong buổi chụp:
              </p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                ${previewPairs
                  .map(
                    ([left, right]) =>
                      `<tr>${renderPreviewCell(left)}${renderPreviewCell(right)}</tr>`,
                  )
                  .join('')}
              </table>
              ${
                (options.photoPreviews?.length ?? 0) > previews.length
                  ? `<p style="margin:8px 0 0;text-align:center;color:#64748b;font-size:12px;">+ Còn ${(options.photoPreviews?.length ?? 0) - previews.length} ảnh khác trong thư mục Google Drive</p>`
                  : ''
              }
            </td>
          </tr>
        `
        : '';

    const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${subject}</title>
    </head>
    <body style="margin:0;padding:0;background-color:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#20283a;-webkit-text-size-adjust:100%;">
      <div style="display:none;font-size:1px;color:#f4f7fb;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
        Album ảnh nhóm phòng #${roomCode} đã sẵn sàng. Hãy tải kỷ niệm của bạn trước ngày ${expireDateStr}.
      </div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f7fb;">
        <tr>
          <td align="center" style="padding:32px 14px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e5eaf2;border-radius:20px;overflow:hidden;">
              <tr>
                <td align="center" bgcolor="#7954e8" style="padding:30px 24px 32px;background-color:#7954e8;background-image:linear-gradient(120deg,#635bdf 0%,#8c4de8 52%,#e84f9b 100%);">
                  <p style="margin:0 0 14px;color:#ffffff;font-size:13px;font-weight:bold;letter-spacing:2px;">KH BOOTH</p>
                  <p style="margin:0;color:#ffffff;font-size:25px;line-height:32px;font-weight:bold;">${isBooking ? 'Album sự kiện đã sẵn sàng' : 'Kỷ niệm của bạn đã sẵn sàng'}</p>
                  <p style="margin:10px 0 0;color:#f5edff;font-size:14px;line-height:22px;">${isBooking ? `Album ảnh & video sự kiện ${safeEventName} đã được lưu thành công` : 'Album buổi chụp nhóm đã được lưu thành công'}</p>
                </td>
              </tr>
              <tr>
                <td style="padding:32px 30px 12px;">
                  <p style="margin:0 0 12px;color:#20283a;font-size:16px;line-height:24px;">Xin chào <strong>${recipientName}</strong>,</p>
                  <p style="margin:0;color:#566176;font-size:14px;line-height:23px;">
                    ${
                      isBooking
                        ? `Cảm ơn bạn đã tin tưởng đồng hành cùng KH Booth trong sự kiện <strong style="color:#7045d8;">${safeEventName}</strong> (<strong style="color:#7045d8;">#${roomCode}</strong>). Toàn bộ ảnh và video đã được bàn giao lên Google Drive để bạn xem và tải về.`
                        : `Cảm ơn bạn và mọi người đã cùng tạo nên những khoảnh khắc thật vui tại KH Booth. Album của phòng <strong style="color:#7045d8;">#${roomCode}</strong> đã sẵn sàng để cả nhóm xem và tải về.`
                    }
                  </p>
                </td>
              </tr>
              <tr>
                <td style="padding:18px 30px 0;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f7f8fc;border:1px solid #edf0f6;border-radius:14px;">
                    <tr>
                      <td style="padding:18px 20px 8px;">
                        <p style="margin:0;color:#20283a;font-size:14px;line-height:20px;font-weight:bold;">Trong album có</p>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:0 20px 16px;">
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                          ${mediaRows}
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              ${photoGallerySection}
              <tr>
                <td align="center" style="padding:28px 30px 10px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" bgcolor="#7852e8" style="border-radius:999px;background-color:#7852e8;background-image:linear-gradient(110deg,#5b4be8 0%,#a33de0 100%);">
                        <a href="${primaryUrl}" target="_blank" style="display:inline-block;padding:15px 28px;border:1px solid #7852e8;border-radius:999px;color:#ffffff;font-size:14px;line-height:20px;font-weight:bold;text-decoration:none;">
                          ${primaryCtaLabel}
                        </a>
                      </td>
                    </tr>
                  </table>
                  <p style="margin:12px 0 0;color:#8a93a5;font-size:11px;line-height:18px;">Nút không hoạt động? Sao chép liên kết này vào trình duyệt:</p>
                  <p style="margin:3px 0 0;word-break:break-all;color:#7045d8;font-size:11px;line-height:18px;">
                    <a href="${primaryUrl}" style="color:#7045d8;text-decoration:underline;">${primaryUrl}</a>
                  </p>
                  ${fallbackWebUrl ? `<p style="margin:8px 0 0;color:#64748b;font-size:11px;line-height:18px;">Hoặc xem bản dự phòng trực tiếp trên website: <a href="${fallbackWebUrl}" style="color:#7045d8;text-decoration:underline;">${fallbackWebUrl}</a></p>` : ''}
                </td>
              </tr>
              <tr>
                <td style="padding:20px 30px 30px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#fff7ed;border:1px solid #fed7aa;border-radius:12px;">
                    <tr>
                      <td width="42" align="center" valign="top" style="padding:16px 0 16px 14px;font-size:19px;">⏳</td>
                      <td style="padding:16px 16px 16px 8px;">
                        <p style="margin:0 0 5px;color:#9a4d10;font-size:13px;line-height:19px;font-weight:bold;">Album được lưu trong 7 ngày</p>
                        <p style="margin:0;color:#79553b;font-size:12px;line-height:19px;">
                          Album sẽ tự động xóa vào <strong>${expireDateStr}</strong>. Vui lòng tải ảnh, video và GIF về thiết bị trước thời hạn này; dữ liệu đã xóa không thể khôi phục.
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <tr>
                <td align="center" style="padding:19px 24px 22px;border-top:1px solid #edf0f6;background-color:#fbfcfe;">
                  <p style="margin:0;color:#465168;font-size:12px;line-height:19px;font-weight:bold;">KH Booth Photo Studio</p>
                  <p style="margin:4px 0 0;color:#8a93a5;font-size:11px;line-height:18px;">Lưu giữ khoảnh khắc, sẻ chia kỷ niệm.</p>
                  <p style="margin:12px 0 0;color:#a0a8b7;font-size:10px;line-height:16px;">© 2026 KH Booth. Email này được gửi tự động, vui lòng không trả lời.</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
    `;

    const text = [
      `Xin chào ${options.recipientName},`,
      '',
      isBooking
        ? `Album sự kiện ${options.eventName || ''} (${options.roomCode}) tại KH Booth đã sẵn sàng.`
        : `Album kỷ niệm phòng #${options.roomCode} tại KH Booth đã sẵn sàng.`,
      `Trong album có ${options.photoCount} ảnh${options.hasVideo ? ', 1 video hậu trường' : ''}${options.hasGif ? ', 1 ảnh động GIF' : ''}.`,
      '',
      `Mở album Google Drive: ${options.driveFolderUrl || options.albumUrl}`,
      ...(options.driveFolderUrl ? [`Xem dự phòng trên web: ${options.albumUrl}`] : []),
      '',
      `Album sẽ tự động xóa vào ${expireDateStr}. Vui lòng tải nội dung về thiết bị trước thời hạn này.`,
      '',
      'KH Booth Photo Studio',
    ].join('\n');

    try {
      await this.transporter.sendMail({
        from,
        to: options.toEmail,
        subject,
        html,
        text,
      });
      this.logger.log(
        `Đã gửi email album phòng #${options.roomCode} tới: ${options.toEmail}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Lỗi khi gửi email album tới ${options.toEmail}: ${error.message}`,
      );
    }
  }

  async sendAlbumExpiringEmail(
    options: SendAlbumExpiringEmailOptions,
  ): Promise<void> {
    if (!this.transporter) {
      this.initTransporter();
      if (!this.transporter) return;
    }

    const mail = this.configService.get('mail');
    const from = mail?.from || `KH Booth <${mail?.user}>`;
    const expireDateStr = options.expiresAt.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const recipientName = escapeHtml(options.recipientName);
    const roomCode = escapeHtml(options.roomCode);
    const primaryUrl = escapeHtml(options.driveFolderUrl || options.albumUrl);
    const fallbackUrl = options.driveFolderUrl ? escapeHtml(options.albumUrl) : null;
    const subject = `⏳ Sắp tự động xóa sau 2 ngày: Album ảnh #${options.roomCode} | KH Booth`;

    const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head><meta charset="UTF-8" /><title>${subject}</title></head>
    <body style="margin:0;padding:0;background-color:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#20283a;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f7fb;">
        <tr>
          <td align="center" style="padding:32px 14px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:580px;background-color:#ffffff;border:1px solid #fed7aa;border-radius:20px;overflow:hidden;">
              <tr>
                <td align="center" style="padding:26px 24px;background-image:linear-gradient(120deg,#ea580c 0%,#f59e0b 100%);color:#ffffff;">
                  <p style="margin:0 0 8px;font-size:12px;font-weight:bold;letter-spacing:2px;">KH BOOTH NHẮC HẠN</p>
                  <p style="margin:0;font-size:22px;font-weight:bold;">Album #${roomCode} sẽ bị xóa sau 2 ngày</p>
                </td>
              </tr>
              <tr>
                <td style="padding:26px 28px 20px;">
                  <p style="margin:0 0 12px;font-size:15px;">Xin chào <strong>${recipientName}</strong>,</p>
                  <p style="margin:0 0 18px;color:#475569;font-size:14px;line-height:22px;">
                    Thư mục ảnh và video buổi chụp <strong>#${roomCode}</strong> trên Google Drive sẽ tự động xóa vĩnh viễn vào <strong>${expireDateStr}</strong>. Hãy mở thư mục và tải toàn bộ kỷ niệm về máy trước thời điểm này nhé!
                  </p>
                  <div style="text-align:center;margin:24px 0 14px;">
                    <a href="${primaryUrl}" target="_blank" style="display:inline-block;padding:13px 26px;background-color:#ea580c;color:#ffffff;border-radius:999px;font-size:14px;font-weight:bold;text-decoration:none;">
                      Mở thư mục Google Drive & Tải ngay
                    </a>
                  </div>
                  ${fallbackUrl ? `<p style="margin:10px 0 0;text-align:center;color:#64748b;font-size:12px;">Bản dự phòng trên web: <a href="${fallbackUrl}" style="color:#7045d8;">${fallbackUrl}</a></p>` : ''}
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>`;

    const text = [
      `Xin chào ${options.recipientName},`,
      `Album #${options.roomCode} trên Google Drive sẽ tự động xóa vào ${expireDateStr}.`,
      `Mở và tải ảnh ngay: ${options.driveFolderUrl || options.albumUrl}`,
    ].join('\n');

    try {
      await this.transporter.sendMail({
        from,
        to: options.toEmail,
        subject,
        html,
        text,
      });
      this.logger.log(
        `Đã gửi email nhắc hạn album #${options.roomCode} tới: ${options.toEmail}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Lỗi gửi email nhắc hạn tới ${options.toEmail}: ${error.message}`,
      );
    }
  }
}
