import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

export interface SendAlbumReadyEmailOptions {
  toEmail: string;
  recipientName: string;
  roomCode: string;
  albumUrl: string;
  expiresAt: Date;
  photoCount: number;
  hasVideo: boolean;
  hasGif: boolean;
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
      this.logger.warn('Chưa cấu hình MAIL_USER hoặc MAIL_PASSWORD, MailService sẽ không thể gửi email.');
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

  async sendAlbumReadyEmail(options: SendAlbumReadyEmailOptions): Promise<void> {
    if (!this.transporter) {
      this.initTransporter();
      if (!this.transporter) {
        this.logger.error('Không thể gửi mail vì Transporter chưa được khởi tạo');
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

    const subject = `🎉 [KH BOOTH] Bộ ảnh & video kỷ niệm nhóm (Phòng #${options.roomCode}) đã sẵn sàng!`;

    const html = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <title>${subject}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #1e293b; }
        .card { max-width: 600px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0; }
        .header { background: linear-gradient(135deg, #6366f1 0%, #a855f7 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
        .header h1 { margin: 0 0 8px 0; font-size: 24px; font-weight: 800; }
        .header p { margin: 0; opacity: 0.9; font-size: 14px; }
        .content { padding: 32px 24px; }
        .greeting { font-size: 16px; margin-bottom: 16px; }
        .badge-box { background: #f1f5f9; border-radius: 12px; padding: 16px; margin: 20px 0; }
        .badge-title { font-weight: 600; margin-bottom: 8px; color: #334155; }
        .items-list { list-style: none; padding: 0; margin: 0; }
        .items-list li { padding: 4px 0; display: flex; align-items: center; font-size: 14px; }
        .btn-container { text-align: center; margin: 32px 0; }
        .btn { display: inline-block; background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: #ffffff !important; text-decoration: none; padding: 14px 32px; border-radius: 50px; font-weight: bold; font-size: 15px; box-shadow: 0 4px 14px rgba(79, 70, 229, 0.4); }
        .warning-box { background: #fff1f2; border-left: 4px solid #f43f5e; padding: 16px; border-radius: 8px; margin-top: 24px; }
        .warning-title { font-weight: bold; color: #e11d48; margin-bottom: 4px; display: flex; align-items: center; }
        .warning-text { font-size: 13px; color: #881337; margin: 0; line-height: 1.5; }
        .footer { padding: 20px 24px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <h1>KH BOOTH AI PHOTO</h1>
          <p>Kỷ niệm buổi chụp nhóm của bạn đã sẵn sàng</p>
        </div>
        <div class="content">
          <p class="greeting">Xin chào <strong>${options.recipientName}</strong>,</p>
          <p>Cảm ơn bạn cùng bạn bè đã ghé và trải nghiệm tại <strong>KH Booth</strong>! Buổi chụp nhóm tại phòng <strong>#${options.roomCode}</strong> đã hoàn tất thành công.</p>
          
          <div class="badge-box">
            <div class="badge-title">📦 Bộ tài nguyên hoàn tất của phòng bao gồm:</div>
            <ul class="items-list">
              <li>✨ <strong>${options.photoCount}</strong> ảnh chụp kỷ niệm đã chỉnh sửa hoàn chỉnh</li>
              ${options.hasVideo ? '<li>🎥 <strong>1</strong> video hậu trường ghi lại khoảnh khắc</li>' : ''}
              ${options.hasGif ? '<li>🎞️ <strong>1</strong> animation GIF động dễ thương</li>' : ''}
            </ul>
          </div>

          <div class="btn-container">
            <a href="${options.albumUrl}" target="_blank" class="btn">
              🔗 Mở Thư Mục & Tải Về Ngay
            </a>
          </div>

          <div class="warning-box">
            <div class="warning-title">⚠️ LƯU Ý QUAN TRỌNG VỀ THỜI HẠN LƯU TRỮ:</div>
            <p class="warning-text">
              Thư mục này chỉ tồn tại trong vòng <strong>7 ngày</strong> (sẽ tự động xóa vĩnh viễn vào lúc <strong>${expireDateStr}</strong>).<br/>
              Vì lý do bảo mật và dung lượng, sau thời hạn trên toàn bộ ảnh, video và gif sẽ không thể khôi phục lại. Bạn vui lòng tải về thiết bị sớm nhé!
            </p>
          </div>
        </div>
        <div class="footer">
          <p>© 2026 KH Booth Photo Studio. Mọi thắc mắc vui lòng liên hệ bộ phận hỗ trợ khách hàng.</p>
        </div>
      </div>
    </body>
    </html>
    `;

    try {
      await this.transporter.sendMail({
        from,
        to: options.toEmail,
        subject,
        html,
      });
      this.logger.log(`Đã gửi email album phòng #${options.roomCode} tới: ${options.toEmail}`);
    } catch (error: any) {
      this.logger.error(`Lỗi khi gửi email album tới ${options.toEmail}: ${error.message}`);
    }
  }
}

