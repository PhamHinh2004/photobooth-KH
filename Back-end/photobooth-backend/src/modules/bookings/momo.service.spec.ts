import { ConfigService } from '@nestjs/config';
import { MoMoService } from './momo.service';
import * as crypto from 'crypto';

describe('MoMoService', () => {
  let service: MoMoService;
  let configService: ConfigService;

  const mockSecretKey = 'K951B6PE1waDMi640xX0qPDp5hxMKhia';
  const mockAccessKey = 'F8BBA842ECF85';
  const mockPartnerCode = 'MOMO';

  beforeEach(() => {
    configService = new ConfigService({
      momo: {
        partnerCode: mockPartnerCode,
        accessKey: mockAccessKey,
        secretKey: mockSecretKey,
        apiEndpoint: 'https://test-payment.momo.vn/v2/gateway/api/create',
        redirectUrl: 'http://localhost:5173/booking/payment-result',
        ipnUrl: 'http://localhost:3000/api/v1/bookings/payment/momo-ipn',
      },
    });
    service = new MoMoService(configService);
  });

  it('nên tạo link thanh toán MoMo hợp lệ', async () => {
    const res = await service.createPaymentUrl({
      orderId: 'BK_TEST_001',
      amount: 1500000,
      orderInfo: 'Thanh toan test Photobooth',
    });

    expect(res).toBeDefined();
    expect(res.orderId).toBe('BK_TEST_001');
    expect(res.payUrl).toBeDefined();
  });

  it('nên xác thực thành công chữ ký IPN hợp lệ từ MoMo', () => {
    const body: Record<string, any> = {
      partnerCode: mockPartnerCode,
      orderId: 'BK_TEST_001',
      requestId: 'REQ_123',
      amount: 1500000,
      orderInfo: 'Thanh toan test',
      orderType: 'momo_wallet',
      transId: 987654321,
      resultCode: 0,
      message: 'Successful.',
      payType: 'qr',
      responseTime: 1730302800000,
      extraData: '',
    };

    // Sinh chữ ký mẫu chuẩn xác theo secretKey
    const rawSignature = `accessKey=${mockAccessKey}&amount=${body.amount}&extraData=${body.extraData}&message=${body.message}&orderId=${body.orderId}&orderInfo=${body.orderInfo}&orderType=${body.orderType}&partnerCode=${body.partnerCode}&payType=${body.payType}&requestId=${body.requestId}&responseTime=${body.responseTime}&resultCode=${body.resultCode}&transId=${body.transId}`;
    const validSignature = crypto.createHmac('sha256', mockSecretKey).update(rawSignature).digest('hex');

    body.signature = validSignature;

    const isValid = service.verifyIpnSignature(body);
    expect(isValid).toBe(true);
  });

  it('nên từ chối IPN khi chữ ký bị làm giả hoặc sai hash', () => {
    const body = {
      partnerCode: mockPartnerCode,
      orderId: 'BK_TEST_001',
      requestId: 'REQ_123',
      amount: 1500000,
      orderInfo: 'Thanh toan test',
      orderType: 'momo_wallet',
      transId: 987654321,
      resultCode: 0,
      message: 'Successful.',
      payType: 'qr',
      responseTime: 1730302800000,
      extraData: '',
      signature: 'fake_tampered_signature_12345',
    };

    const isValid = service.verifyIpnSignature(body);
    expect(isValid).toBe(false);
  });
});
