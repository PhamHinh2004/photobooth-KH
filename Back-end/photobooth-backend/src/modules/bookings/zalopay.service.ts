import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import {
  CreatePaymentOrderParams,
  PaymentOrderResult,
  PaymentProvider,
} from './payment-providers/payment-provider.interface';

export interface CreateZaloPayOrderParams {
  bookingId?: string;
  orderId?: string;
  targetType?: 'booking' | 'subscription';
  redirectPath?: string;
  amount: number;
  description: string;
  appUser?: string;
}

export interface ZaloPayOrderResponse {
  orderUrl: string;
  qrCode?: string;
  appTransId: string;
  zpTransToken?: string;
  orderToken?: string;
}

export interface ZaloPayCallbackPayload {
  data: string;
  mac: string;
  type?: number;
}

export interface ZaloPayCallbackData {
  app_id: number;
  app_trans_id: string;
  app_time: number;
  app_user: string;
  amount: number;
  embed_data: string;
  item: string;
  zp_trans_id: number | string;
  server_time: number;
  channel: number;
  merchant_user_id?: string;
}

export interface VerifyCallbackResult {
  isValid: boolean;
  data?: ZaloPayCallbackData;
  error?: string;
}

@Injectable()
export class ZaloPayService implements PaymentProvider {
  readonly name = 'zalopay' as const;
  private readonly logger = new Logger(ZaloPayService.name);

  private readonly appId: number;
  private readonly key1: string;
  private readonly key2: string;
  private readonly endpoint: string;
  private readonly queryEndpoint: string;
  private readonly refundEndpoint: string;
  private readonly redirectUrl: string;
  private readonly callbackUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.appId = Number(this.configService.get<number>('zalopay.appId', 553));
    this.key1 = this.configService.get<string>('zalopay.key1', '9phuAOYhan4urywHTh0ndEXiV3pKHr5Q');
    this.key2 = this.configService.get<string>('zalopay.key2', 'Iyz2habzyr7AG8SgvoBCbKwKi3UzlLi3');
    this.endpoint = this.configService.get<string>(
      'zalopay.endpoint',
      'https://sb-openapi.zalopay.vn/v2/create',
    );
    this.queryEndpoint = this.configService.get<string>(
      'zalopay.queryEndpoint',
      'https://sb-openapi.zalopay.vn/v2/query',
    );
    this.refundEndpoint = this.configService.get<string>(
      'zalopay.refundEndpoint',
      'https://sb-openapi.zalopay.vn/v2/refund',
    );
    this.redirectUrl = this.configService.get<string>(
      'zalopay.redirectUrl',
      'http://localhost:5173/booking/payment-result',
    );
    this.callbackUrl = this.configService.get<string>(
      'zalopay.callbackUrl',
      'https://thicken-deduct-dime.ngrok-free.dev/api/v1/bookings/payment/zalopay-callback',
    );
  }

  async createOrder(params: CreatePaymentOrderParams): Promise<PaymentOrderResult> {
    const res = await this.createPaymentUrl(params);
    return {
      provider: 'zalopay',
      orderCode: res.appTransId,
      orderUrl: res.orderUrl,
      qrCodeUrl: res.qrCode || res.orderUrl,
      qrType: 'raw_text',
      zpTransToken: res.zpTransToken,
      orderToken: res.orderToken,
    };
  }

  /**
   * Tạo yêu cầu thanh toán ZaloPay (Open API v2)
   */
  async createPaymentUrl(params: CreateZaloPayOrderParams): Promise<ZaloPayOrderResponse> {
    const {
      bookingId,
      orderId,
      targetType = 'booking',
      redirectPath,
      amount,
      description,
      appUser = 'photobooth_user',
    } = params;
    const refId = orderId || bookingId || 'order';

    // Sinh app_trans_id theo chuẩn: yyMMdd_xxxx
    const now = new Date();
    const yy = String(now.getFullYear()).slice(-2);
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const prefix = `${yy}${mm}${dd}`;
    const cleanId = refId.replace(/-/g, '').slice(0, 8);
    const randomSuffix = Math.random().toString(36).substring(2, 6);
    const typePrefix = targetType === 'subscription' ? 'sub' : 'bk';
    const appTransId = `${prefix}_${typePrefix}${cleanId}_${randomSuffix}`;

    const appTime = Date.now();
    const finalRedirect = redirectPath
      ? redirectPath
      : targetType === 'subscription'
        ? `${this.redirectUrl}?subscriptionId=${refId}&targetType=subscription`
        : `${this.redirectUrl}?bookingId=${refId}`;

    const embedData = JSON.stringify({
      redirecturl: finalRedirect,
      target_type: targetType,
      order_id: refId,
      ...(bookingId ? { booking_id: bookingId } : {}),
    });
    const item = JSON.stringify([
      {
        itemid: refId,
        itemname: description,
        itemprice: Math.round(amount),
        itemquantity: 1,
      },
    ]);

    // Chuỗi ký HMAC SHA256 tạo đơn: appid|app_trans_id|appuser|amount|apptime|embeddata|item
    const dataToSign = `${this.appId}|${appTransId}|${appUser}|${Math.round(amount)}|${appTime}|${embedData}|${item}`;
    const mac = crypto.createHmac('sha256', this.key1).update(dataToSign).digest('hex');

    const formBody = new URLSearchParams({
      app_id: String(this.appId),
      app_user: appUser,
      app_time: String(appTime),
      amount: String(Math.round(amount)),
      app_trans_id: appTransId,
      embed_data: embedData,
      item: item,
      description: description,
      bank_code: '',
      callback_url: this.callbackUrl,
      mac: mac,
    });

    this.logger.log(
      `[ZaloPay] Gửi yêu cầu tạo đơn: appTransId=${appTransId}, target=${targetType}, refId=${refId}, amount=${amount}đ`,
    );

    try {
      const response = await fetch(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formBody.toString(),
      });

      const data = (await response.json()) as any;
      this.logger.log(`[ZaloPay] Phản hồi tạo đơn: ${JSON.stringify(data)}`);

      if (data.return_code !== 1) {
        throw new Error(
          `ZaloPay Error [${data.return_code} - ${data.sub_return_code}]: ${data.return_message || data.sub_return_message}`,
        );
      }

      // Xử lý link checkout:
      let orderUrl = data.order_url || '';
      let qrCode = data.qr_code || '';

      // Nếu order_url là chuỗi VietQR EMVCo (bắt đầu bằng 000201...)
      if (orderUrl.startsWith('000201')) {
        qrCode = orderUrl;
        if (data.zp_trans_token) {
          const tokenPayload = Buffer.from(
            JSON.stringify({ zptranstoken: data.zp_trans_token, appid: this.appId }),
          ).toString('base64');
          orderUrl = `https://qcgateway.zalopay.vn/openinapp?order=${tokenPayload}`;
        }
      }

      return {
        orderUrl,
        qrCode: qrCode || orderUrl,
        appTransId,
        zpTransToken: data.zp_trans_token,
        orderToken: data.order_token,
      };
    } catch (error: any) {
      this.logger.error(`[ZaloPay] Lỗi tạo đơn: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Xác thực chữ ký Webhook Callback từ ZaloPay bằng key2
   */
  verifyCallback(payload: ZaloPayCallbackPayload): VerifyCallbackResult {
    try {
      if (!payload || !payload.data || !payload.mac) {
        return { isValid: false, error: 'Thiếu payload callback (data hoặc mac)' };
      }

      const computedMac = crypto.createHmac('sha256', this.key2).update(payload.data).digest('hex');

      if (computedMac !== payload.mac) {
        return { isValid: false, error: 'Chữ ký MAC không khớp (Invalid MAC)' };
      }

      const data = JSON.parse(payload.data) as ZaloPayCallbackData;
      return { isValid: true, data };
    } catch (err: any) {
      return { isValid: false, error: err.message };
    }
  }

  /**
   * Tạo payload webhook callback giả lập chuẩn ZaloPay v2 (signed with key2) cho môi trường Sandbox
   */
  createSimulatePayload(appTransId: string, amount: number): ZaloPayCallbackPayload {
    const cbData: ZaloPayCallbackData = {
      app_id: this.appId,
      app_trans_id: appTransId,
      app_time: Date.now(),
      app_user: 'sandbox_test_user',
      amount: Math.round(amount),
      embed_data: JSON.stringify({}),
      item: '[]',
      zp_trans_id: Math.floor(1000000000 + Math.random() * 9000000000),
      server_time: Date.now(),
      channel: 38, // Sandbox channel
    };

    const dataString = JSON.stringify(cbData);
    const mac = crypto.createHmac('sha256', this.key2).update(dataString).digest('hex');

    return {
      data: dataString,
      mac: mac,
      type: 1,
    };
  }
}

