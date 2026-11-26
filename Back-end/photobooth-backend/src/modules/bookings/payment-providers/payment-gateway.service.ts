import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ZaloPayService } from '../zalopay.service';
import { SePayService } from './sepay.service';
import {
  CreatePaymentOrderParams,
  PaymentOrderResult,
  PaymentProvider,
  PaymentProviderName,
} from './payment-provider.interface';

export interface ResolvedBookingAmount {
  payableAmount: number;
  originalAmount: number;
  isTestOverride: boolean;
}

@Injectable()
export class PaymentGatewayService {
  private readonly logger = new Logger(PaymentGatewayService.name);
  private readonly providers: Record<PaymentProviderName, PaymentProvider>;

  constructor(
    private readonly configService: ConfigService,
    private readonly sePayService: SePayService,
    private readonly zaloPayService: ZaloPayService,
  ) {
    this.providers = {
      sepay: this.sePayService,
      zalopay: this.zaloPayService,
    };
  }

  getActiveProviderName(): PaymentProviderName {
    const configured = (this.configService.get<string>('sepay.activeProvider', 'sepay') || 'sepay')
      .trim()
      .toLowerCase();
    return configured === 'zalopay' ? 'zalopay' : 'sepay';
  }

  getProvider(name?: PaymentProviderName): PaymentProvider {
    const resolvedName = name || this.getActiveProviderName();
    return this.providers[resolvedName] || this.sePayService;
  }

  /**
   * Áp dụng mức thu tạm thời 1.000đ cho luồng Booking ở đợt deploy 1 (khi SEPAY_BOOKING_AMOUNT_OVERRIDE > 0).
   * Sang đợt deploy 2: đặt SEPAY_BOOKING_AMOUNT_OVERRIDE=0 để thu đúng số tiền gốc của đơn.
   */
  resolveBookingPayableAmount(originalTotal: number): ResolvedBookingAmount {
    const safeOriginal = Math.max(0, Math.round(Number(originalTotal || 0)));
    const overrideAmount = Number(
      this.configService.get<number>('sepay.bookingAmountOverride', 1000),
    );

    if (Number.isFinite(overrideAmount) && overrideAmount > 0) {
      return {
        payableAmount: Math.round(overrideAmount),
        originalAmount: safeOriginal,
        isTestOverride: true,
      };
    }

    return {
      payableAmount: safeOriginal,
      originalAmount: safeOriginal,
      isTestOverride: false,
    };
  }

  async createOrder(
    params: CreatePaymentOrderParams,
    providerOverride?: PaymentProviderName,
  ): Promise<PaymentOrderResult> {
    const provider = this.getProvider(providerOverride);
    this.logger.log(
      `[PaymentGateway] Khởi tạo lệnh thanh toán qua provider=${provider.name}, target=${params.targetType || 'booking'}, amount=${params.amount}đ`,
    );
    return provider.createOrder(params);
  }
}
