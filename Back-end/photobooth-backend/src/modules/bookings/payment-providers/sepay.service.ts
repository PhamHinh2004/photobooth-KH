import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import {
  BankTransferInfo,
  CreatePaymentOrderParams,
  PaymentOrderResult,
  PaymentProvider,
} from './payment-provider.interface';

export interface SePayWebhookPayload {
  id?: number | string;
  gateway?: string;
  transactionDate?: string;
  accountNumber?: string;
  subAccount?: string | null;
  code?: string | null;
  content?: string;
  transferType?: 'in' | 'out' | string;
  description?: string;
  transferAmount?: number | string;
  referenceCode?: string;
  accumulated?: number | string;
  [key: string]: any;
}

export interface VerifySePayWebhookResult {
  isValid: boolean;
  ignored?: boolean;
  unauthorized?: boolean;
  error?: string;
  data?: {
    orderCode: string;
    transactionId: string;
    amount: number;
    gateway: string;
    content: string;
    accountNumber: string;
    subAccount: string | null;
    referenceCode: string;
  };
}

@Injectable()
export class SePayService implements PaymentProvider {
  readonly name = 'sepay' as const;
  private readonly logger = new Logger(SePayService.name);

  private readonly bankCode: string;
  private readonly bankName: string;
  private readonly accountNumber: string;
  private readonly accountName: string;
  private readonly orderPrefix: string;
  private readonly qrTemplate: string;
  private readonly qrBaseUrl: string;
  private readonly webhookApiKey: string;
  private readonly webhookUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.bankCode = this.configService.get<string>('sepay.bankCode', 'ACB');
    this.bankName = this.configService.get<string>(
      'sepay.bankName',
      'ACB - Ngân hàng TMCP Á Châu',
    );
    this.accountNumber = this.configService.get<string>('sepay.accountNumber', 'LOCSPAY000342537');
    this.accountName = this.configService.get<string>('sepay.accountName', 'DUONG THE KHANH');
    this.orderPrefix = (this.configService.get<string>('sepay.orderPrefix', 'KH') || 'KH')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    this.qrTemplate = this.configService.get<string>('sepay.qrTemplate', 'compact');
    this.qrBaseUrl = this.configService.get<string>('sepay.qrBaseUrl', 'https://qr.sepay.vn/img');
    this.webhookApiKey = this.configService.get<string>('sepay.webhookApiKey', '');
    this.webhookUrl = this.configService.get<string>(
      'sepay.webhookUrl',
      'https://photobooth-kh-api.duckdns.org/api/v1/bookings/payment/sepay-webhook',
    );
  }

  /**
   * Sinh mã nội dung chuyển khoản chỉ gồm chữ in hoa + số viết liền (không dấu `_`, `-`)
   * để tránh app ngân hàng tự động xóa ký tự đặc biệt khi chuyển khoản VietQR.
   * Format: <PREFIX><BK|SUB><8_CHAR_ID><4_HEX_NONCE> (VD: KHBK1A2B3C4DA9F0)
   */
  generateOrderCode(refId: string, targetType: 'booking' | 'subscription' = 'booking'): string {
    const cleanRef = refId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase();
    const typeTag = targetType === 'subscription' ? 'SUB' : 'BK';
    const nonce = crypto.randomBytes(2).toString('hex').toUpperCase();
    return `${this.orderPrefix}${typeTag}${cleanRef}${nonce}`;
  }

  buildVietQrImageUrl(amount: number, transferContent: string): string {
    const query = new URLSearchParams({
      acc: this.accountNumber,
      bank: this.bankCode,
      amount: String(Math.max(1000, Math.round(amount))),
      des: transferContent,
      template: this.qrTemplate,
    });
    return `${this.qrBaseUrl}?${query.toString()}`;
  }

  async createOrder(params: CreatePaymentOrderParams): Promise<PaymentOrderResult> {
    const targetType = params.targetType || 'booking';
    const refId = params.orderId || params.bookingId || 'ORDER';
    const roundedAmount = Math.max(1000, Math.round(params.amount));
    const orderCode = this.generateOrderCode(refId, targetType);
    const qrImageUrl = this.buildVietQrImageUrl(roundedAmount, orderCode);

    const bankInfo: BankTransferInfo = {
      bank_code: this.bankCode,
      bank_name: this.bankName,
      account_number: this.accountNumber,
      account_name: this.accountName,
      transfer_content: orderCode,
      amount: roundedAmount,
      qr_image_url: qrImageUrl,
    };

    this.logger.log(
      `[SePay] Tạo lệnh chuyển khoản VietQR: orderCode=${orderCode}, target=${targetType}, bank=${this.bankCode}, acc=${this.accountNumber}, amount=${roundedAmount}đ`,
    );

    return {
      provider: 'sepay',
      orderCode,
      orderUrl: qrImageUrl,
      qrCodeUrl: qrImageUrl,
      qrType: 'image_url',
      bankInfo,
    };
  }

  private safeTokenCompare(provided: string, expected: string): boolean {
    const a = Buffer.from(provided, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  private verifyAuthorizationHeader(authHeader?: string): boolean {
    if (!this.webhookApiKey) {
      const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
      if (nodeEnv === 'production') {
        this.logger.error('[SePay Webhook] Thiếu SEPAY_WEBHOOK_API_KEY trên môi trường production');
        return false;
      }
      this.logger.warn(
        '[SePay Webhook] SEPAY_WEBHOOK_API_KEY chưa được cấu hình — bỏ qua kiểm tra API Key trên môi trường dev',
      );
      return true;
    }

    if (!authHeader) return false;
    const match = authHeader.trim().match(/^(?:Apikey|Bearer)\s+(.+)$/i);
    const providedKey = (match ? match[1] : authHeader).trim();
    return this.safeTokenCompare(providedKey, this.webhookApiKey);
  }

  extractOrderCode(payload: SePayWebhookPayload): string | null {
    const escapedPrefix = this.orderPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`${escapedPrefix}(?:BK|SUB)[A-Z0-9]{6,20}`, 'i');

    const rawCode = String(payload.code || '').trim();
    if (rawCode) {
      const normalizedCode = rawCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      if (pattern.test(normalizedCode)) {
        const matched = normalizedCode.match(pattern);
        return matched ? matched[0].toUpperCase() : normalizedCode;
      }
    }

    const combinedText = `${payload.content || ''} ${payload.description || ''}`;
    const directMatch = combinedText.match(pattern);
    if (directMatch) {
      return directMatch[0].toUpperCase();
    }

    const compactText = combinedText.replace(/[^a-zA-Z0-9]/g, '');
    const compactMatch = compactText.match(pattern);
    if (compactMatch) {
      return compactMatch[0].toUpperCase();
    }

    return rawCode ? rawCode.replace(/[^a-zA-Z0-9]/g, '').toUpperCase() : null;
  }

  verifyAndParseWebhook(
    payload: SePayWebhookPayload,
    authHeader?: string,
  ): VerifySePayWebhookResult {
    if (!this.verifyAuthorizationHeader(authHeader)) {
      return {
        isValid: false,
        unauthorized: true,
        error: 'Authorization API Key không hợp lệ',
      };
    }

    if (!payload || typeof payload !== 'object') {
      return { isValid: false, error: 'Payload webhook SePay không hợp lệ' };
    }

    const transferType = String(payload.transferType || '').toLowerCase();
    if (transferType !== 'in') {
      return {
        isValid: true,
        ignored: true,
        error: `Bỏ qua giao dịch không phải tiền vào (transferType=${transferType || 'empty'})`,
      };
    }

    const orderCode = this.extractOrderCode(payload);
    if (!orderCode) {
      return {
        isValid: true,
        ignored: true,
        error: 'Không tìm thấy mã đơn hàng trong nội dung chuyển khoản',
      };
    }

    const amount = Number(payload.transferAmount || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return { isValid: false, error: 'Số tiền chuyển khoản không hợp lệ' };
    }

    const txId = payload.id
      ? `SEPAY_${payload.id}`
      : payload.referenceCode
        ? `SEPAY_${payload.referenceCode}`
        : `SEPAY_${Date.now()}`;

    return {
      isValid: true,
      data: {
        orderCode,
        transactionId: txId,
        amount: Math.round(amount),
        gateway: String(payload.gateway || this.bankCode),
        content: String(payload.content || payload.description || ''),
        accountNumber: String(payload.accountNumber || this.accountNumber),
        subAccount: payload.subAccount ? String(payload.subAccount) : null,
        referenceCode: String(payload.referenceCode || ''),
      },
    };
  }

  getConfigSummary() {
    return {
      bankCode: this.bankCode,
      bankName: this.bankName,
      accountNumber: this.accountNumber,
      accountName: this.accountName,
      orderPrefix: this.orderPrefix,
      qrTemplate: this.qrTemplate,
      qrBaseUrl: this.qrBaseUrl,
      webhookUrl: this.webhookUrl,
      hasWebhookApiKey: Boolean(this.webhookApiKey),
      webhookApiKey: this.webhookApiKey,
    };
  }
}
