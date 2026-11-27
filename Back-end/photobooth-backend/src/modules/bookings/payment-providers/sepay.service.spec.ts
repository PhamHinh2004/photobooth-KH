import { ConfigService } from '@nestjs/config';
import { SePayService } from './sepay.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { ZaloPayService } from '../zalopay.service';

describe('SePayService & PaymentGatewayService', () => {
  const buildConfig = (overrides: Record<string, any> = {}) => {
    const values: Record<string, any> = {
      'sepay.activeProvider': 'sepay',
      'sepay.bankCode': 'ACB',
      'sepay.bankName': 'ACB - Ngân hàng TMCP Á Châu',
      'sepay.accountNumber': 'VQRQ123456',
      'sepay.accountName': 'DUONG THE KHANH',
      'sepay.orderPrefix': 'KH',
      'sepay.qrTemplate': 'compact',
      'sepay.qrBaseUrl': 'https://qr.sepay.vn/img',
      'sepay.webhookApiKey': 'super-secret-sepay-key',
      'sepay.webhookUrl': 'https://api.example.com/api/v1/bookings/payment/sepay-webhook',
      'sepay.bookingAmountOverride': 0,
      NODE_ENV: 'production',
      ...overrides,
    };

    return {
      get: jest.fn((key: string, defaultVal?: any) =>
        key in values ? values[key] : defaultVal,
      ),
    } as unknown as ConfigService;
  };

  it('tạo mã đơn VietQR chỉ gồm chữ in hoa + số và URL ảnh SePay chuẩn ACB', async () => {
    const sepay = new SePayService(buildConfig());
    const order = await sepay.createOrder({
      bookingId: '8f3a12c4-9999-4111-8111-111111111111',
      targetType: 'booking',
      amount: 1000,
      description: 'Test booking',
    });

    expect(order.provider).toBe('sepay');
    expect(order.qrType).toBe('image_url');
    expect(order.orderCode).toMatch(/^KHBK8F3A12C4[A-F0-9]{4}$/);
    expect(order.qrCodeUrl).toContain('https://qr.sepay.vn/img?');
    expect(order.qrCodeUrl).toContain('acc=VQRQ123456');
    expect(order.qrCodeUrl).toContain('bank=ACB');
    expect(order.qrCodeUrl).toContain('amount=1000');
    expect(order.qrCodeUrl).toContain(`des=${order.orderCode}`);
    expect(order.bankInfo?.account_name).toBe('DUONG THE KHANH');
  });

  it('xác thực Header Apikey đúng và từ chối key sai', () => {
    const sepay = new SePayService(buildConfig());

    const bad = sepay.verifyAndParseWebhook(
      {
        id: 101,
        transferType: 'in',
        transferAmount: 1000,
        code: 'KHBK8F3A12C4ABCD',
        content: 'KHBK8F3A12C4ABCD',
      },
      'Apikey wrong-key',
    );
    expect(bad.isValid).toBe(false);
    expect(bad.unauthorized).toBe(true);

    const ok = sepay.verifyAndParseWebhook(
      {
        id: 102,
        gateway: 'ACB',
        transferType: 'in',
        transferAmount: 1000,
        code: null,
        content: 'MBVCB.123456.KHBK8F3A12C4ABCD.CT tu ACB',
        referenceCode: 'FT261127001',
      },
      'Apikey super-secret-sepay-key',
    );
    expect(ok.isValid).toBe(true);
    expect(ok.ignored).toBeUndefined();
    expect(ok.data?.orderCode).toBe('KHBK8F3A12C4ABCD');
    expect(ok.data?.amount).toBe(1000);
    expect(ok.data?.transactionId).toBe('SEPAY_102');
  });

  it('bỏ qua an toàn giao dịch tiền ra (transferType = out)', () => {
    const sepay = new SePayService(buildConfig());
    const result = sepay.verifyAndParseWebhook(
      {
        id: 103,
        transferType: 'out',
        transferAmount: 500000,
        content: 'Rut tien ra ngoai',
      },
      'Apikey super-secret-sepay-key',
    );

    expect(result.isValid).toBe(true);
    expect(result.ignored).toBe(true);
  });

  it('áp dụng tạm thu 1.000đ cho Booking ở đợt deploy 1 và thu đúng giá gốc khi override = 0', () => {
    const cfgDeploy1 = buildConfig({ 'sepay.bookingAmountOverride': 1000 });
    const gw1 = new PaymentGatewayService(
      cfgDeploy1,
      new SePayService(cfgDeploy1),
      new ZaloPayService(cfgDeploy1),
    );
    expect(gw1.resolveBookingPayableAmount(4800000)).toEqual({
      payableAmount: 1000,
      originalAmount: 4800000,
      isTestOverride: true,
    });

    const cfgDeploy2 = buildConfig({ 'sepay.bookingAmountOverride': 0 });
    const gw2 = new PaymentGatewayService(
      cfgDeploy2,
      new SePayService(cfgDeploy2),
      new ZaloPayService(cfgDeploy2),
    );
    expect(gw2.resolveBookingPayableAmount(4800000)).toEqual({
      payableAmount: 4800000,
      originalAmount: 4800000,
      isTestOverride: false,
    });
  });

  it('tạo lệnh VietQR SePay và bóc tách webhook đúng cho giao dịch Gói thành viên (KHSUB...)', async () => {
    const cfg = buildConfig({ 'sepay.bookingAmountOverride': 1000 });
    const sepay = new SePayService(cfg);
    const gw = new PaymentGatewayService(
      cfg,
      sepay,
      new ZaloPayService(cfg),
    );

    const order = await gw.createOrder({
      orderId: '99999999-aaaa-bbbb-cccc-1234567890ab',
      targetType: 'subscription',
      amount: 19000,
      description: 'Dang ky KH Plus Pass Tuan',
    });

    expect(order.provider).toBe('sepay');
    expect(order.qrType).toBe('image_url');
    expect(order.orderCode).toMatch(/^KHSUB99999999[A-Z0-9]{4}$/);
    expect(order.bankInfo?.amount).toBe(19000);
    expect(order.qrCodeUrl).toContain('amount=19000');

    const webhookRes = sepay.verifyAndParseWebhook(
      {
        id: 205,
        gateway: 'ACB',
        transferType: 'in',
        transferAmount: 19000,
        content: `MBVCB.998877.${order.orderCode}.CT tu VCB`,
        referenceCode: 'FT2633199999',
      },
      'Apikey super-secret-sepay-key',
    );

    expect(webhookRes.isValid).toBe(true);
    expect(webhookRes.ignored).toBeUndefined();
    expect(webhookRes.data?.orderCode).toBe(order.orderCode);
    expect(webhookRes.data?.amount).toBe(19000);
    expect(webhookRes.data?.transactionId).toBe('SEPAY_205');
  });
});
