import { ConfigService } from '@nestjs/config';
import { ZaloPayService } from './zalopay.service';
import * as crypto from 'crypto';

describe('ZaloPayService', () => {
  let service: ZaloPayService;
  let configService: ConfigService;

  beforeEach(() => {
    configService = new ConfigService({
      zalopay: {
        appId: 553,
        key1: '9phuAOYhan4urywHTh0ndEXiV3pKHr5Q',
        key2: 'Iyz2habzyr7AG8SgvoBCbKwKi3UzlLi3',
        endpoint: 'https://sb-openapi.zalopay.vn/v2/create',
        queryEndpoint: 'https://sb-openapi.zalopay.vn/v2/query',
        refundEndpoint: 'https://sb-openapi.zalopay.vn/v2/refund',
        redirectUrl: 'http://localhost:5173/booking/payment-result',
        callbackUrl: 'https://thicken-deduct-dime.ngrok-free.dev/api/v1/bookings/payment/zalopay-callback',
      },
    });

    service = new ZaloPayService(configService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('verifyCallback', () => {
    it('should verify valid callback payload signed with key2', () => {
      const simulatePayload = service.createSimulatePayload('261114_test_order_123', 500000);
      const result = service.verifyCallback(simulatePayload);

      expect(result.isValid).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data?.app_trans_id).toBe('261114_test_order_123');
      expect(result.data?.amount).toBe(500000);
    });

    it('should reject invalid MAC signature', () => {
      const simulatePayload = service.createSimulatePayload('261114_test_order_123', 500000);
      const invalidPayload = {
        ...simulatePayload,
        mac: 'fake_mac_invalid_123456',
      };

      const result = service.verifyCallback(invalidPayload);
      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Chữ ký MAC không khớp');
    });

    it('should reject payload with missing data or mac', () => {
      const result = service.verifyCallback({ data: '', mac: '' });
      expect(result.isValid).toBe(false);
    });
  });
});

