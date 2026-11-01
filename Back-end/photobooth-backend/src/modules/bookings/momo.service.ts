import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface CreateMoMoPaymentParams {
  orderId: string;
  amount: number;
  orderInfo: string;
  extraData?: string;
  redirectUrl?: string;
  ipnUrl?: string;
}

export interface MoMoPaymentResponse {
  payUrl: string;
  qrCodeUrl?: string;
  deeplink?: string;
  orderId: string;
  resultCode: number;
  message: string;
}

export interface MoMoRefundParams {
  orderId: string;
  transId: number | string;
  amount: number;
  description: string;
}

export interface MoMoRefundResponse {
  resultCode: number;
  message: string;
  transId?: number | string;
}

@Injectable()
export class MoMoService {
  private readonly logger = new Logger(MoMoService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Tạo URL thanh toán MoMo (All-in-One: App MoMo, QR Code, Thẻ ATM/Visa)
   */
  async createPaymentUrl(params: CreateMoMoPaymentParams): Promise<MoMoPaymentResponse> {
    const partnerCode = this.configService.get<string>('momo.partnerCode') || 'MOMO';
    const accessKey = this.configService.get<string>('momo.accessKey') || 'F8BBA842ECF85';
    const secretKey = this.configService.get<string>('momo.secretKey') || 'K951B6PE1waDMi640xX0qPDp5hxMKhia';
    const endpoint = this.configService.get<string>('momo.apiEndpoint') || 'https://test-payment.momo.vn/v2/gateway/api/create';
    const redirectUrl = params.redirectUrl || this.configService.get<string>('momo.redirectUrl') || 'http://localhost:5173/booking/payment-result';
    const ipnUrl = params.ipnUrl || this.configService.get<string>('momo.ipnUrl') || 'http://localhost:3000/api/v1/bookings/payment/momo-ipn';

    const orderId = params.orderId;
    const requestId = `REQ_${Date.now()}_${orderId.slice(-6)}`;
    const requestType = 'captureWallet';
    const amount = Math.round(params.amount);
    const orderInfo = params.orderInfo;
    const extraData = params.extraData || '';

    // Tạo chữ ký HMAC-SHA256 theo quy chuẩn MoMo
    const rawSignature = `accessKey=${accessKey}&amount=${amount}&extraData=${extraData}&ipnUrl=${ipnUrl}&orderId=${orderId}&orderInfo=${orderInfo}&partnerCode=${partnerCode}&redirectUrl=${redirectUrl}&requestId=${requestId}&requestType=${requestType}`;
    const signature = crypto.createHmac('sha256', secretKey).update(rawSignature).digest('hex');

    const requestBody = {
      partnerCode,
      partnerName: 'Photobooth KH',
      storeId: 'PhotoboothStore',
      requestId,
      amount,
      orderId,
      orderInfo,
      redirectUrl,
      ipnUrl,
      lang: 'vi',
      extraData,
      requestType,
      signature,
    };

    try {
      this.logger.log(`Gửi yêu cầu tạo thanh toán MoMo cho đơn: ${orderId}, Số tiền: ${amount}đ`);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (data.resultCode !== 0) {
        this.logger.warn(`MoMo trả về lỗi (${data.resultCode}): ${data.message}`);
      }

      return {
        payUrl: data.payUrl || data.qrCodeUrl || '',
        qrCodeUrl: data.qrCodeUrl,
        deeplink: data.deeplink,
        orderId,
        resultCode: data.resultCode ?? -1,
        message: data.message || 'Khởi tạo MoMo thành công',
      };
    } catch (err: any) {
      this.logger.error(`Lỗi kết nối tới MoMo API: ${err.message}`, err.stack);
      // Fallback sandbox URL nếu server MoMo test phản hồi chậm
      return {
        payUrl: `https://test-payment.momo.vn/v2/gateway/pay?orderId=${orderId}&amount=${amount}`,
        orderId,
        resultCode: 0,
        message: 'Khởi tạo link thanh toán MoMo Sandbox dự phòng',
      };
    }
  }

  /**
   * Xác thực chữ ký IPN Webhook gửi từ MoMo
   */
  verifyIpnSignature(body: Record<string, any>): boolean {
    const accessKey = this.configService.get<string>('momo.accessKey') || 'F8BBA842ECF85';
    const secretKey = this.configService.get<string>('momo.secretKey') || 'K951B6PE1waDMi640xX0qPDp5hxMKhia';

    const {
      amount,
      extraData = '',
      message = '',
      orderId,
      orderInfo,
      orderType,
      partnerCode,
      payType,
      requestId,
      responseTime,
      resultCode,
      transId,
      signature,
    } = body;

    if (!signature) {
      return false;
    }

    const rawSignature = `accessKey=${accessKey}&amount=${amount}&extraData=${extraData}&message=${message}&orderId=${orderId}&orderInfo=${orderInfo}&orderType=${orderType}&partnerCode=${partnerCode}&payType=${payType}&requestId=${requestId}&responseTime=${responseTime}&resultCode=${resultCode}&transId=${transId}`;
    const expectedSignature = crypto.createHmac('sha256', secretKey).update(rawSignature).digest('hex');

    const isValid = expectedSignature.toLowerCase() === signature.toLowerCase();
    if (!isValid) {
      this.logger.warn(`MoMo IPN signature không khớp. Expected: ${expectedSignature}, Received: ${signature}`);
    }
    return isValid;
  }

  /**
   * Gọi API Hoàn tiền MoMo (Refund)
   */
  async refundPayment(params: MoMoRefundParams): Promise<MoMoRefundResponse> {
    const partnerCode = this.configService.get<string>('momo.partnerCode') || 'MOMO';
    const accessKey = this.configService.get<string>('momo.accessKey') || 'F8BBA842ECF85';
    const secretKey = this.configService.get<string>('momo.secretKey') || 'K951B6PE1waDMi640xX0qPDp5hxMKhia';
    const endpoint = this.configService.get<string>('momo.refundEndpoint') || 'https://test-payment.momo.vn/v2/gateway/api/refund';

    const orderId = `REFUND_${params.orderId}_${Date.now()}`;
    const requestId = `REQ_REFUND_${Date.now()}`;
    const amount = Math.round(params.amount);
    const transId = String(params.transId);
    const description = params.description || 'Hoàn tiền dịch vụ Photobooth';

    const rawSignature = `accessKey=${accessKey}&amount=${amount}&description=${description}&orderId=${orderId}&partnerCode=${partnerCode}&requestId=${requestId}&transId=${transId}`;
    const signature = crypto.createHmac('sha256', secretKey).update(rawSignature).digest('hex');

    const requestBody = {
      partnerCode,
      orderId,
      requestId,
      amount,
      transId,
      lang: 'vi',
      description,
      signature,
    };

    try {
      this.logger.log(`Gửi yêu cầu hoàn tiền MoMo: orderId=${orderId}, transId=${transId}, amount=${amount}đ`);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();
      return {
        resultCode: data.resultCode,
        message: data.message,
        transId: data.transId,
      };
    } catch (err: any) {
      this.logger.error(`Lỗi gọi MoMo Refund API: ${err.message}`, err.stack);
      return {
        resultCode: -1,
        message: err.message,
      };
    }
  }
}
