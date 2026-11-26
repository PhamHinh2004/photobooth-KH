export type PaymentProviderName = 'sepay' | 'zalopay';

export interface BankTransferInfo {
  bank_code: string;
  bank_name: string;
  account_number: string;
  account_name: string;
  transfer_content: string;
  amount: number;
  qr_image_url: string;
}

export interface CreatePaymentOrderParams {
  bookingId?: string;
  orderId?: string;
  targetType?: 'booking' | 'subscription';
  redirectPath?: string;
  amount: number;
  description: string;
  appUser?: string;
}

export interface PaymentOrderResult {
  provider: PaymentProviderName;
  orderCode: string;
  orderUrl: string;
  qrCodeUrl: string;
  qrType: 'image_url' | 'raw_text';
  zpTransToken?: string;
  orderToken?: string;
  bankInfo?: BankTransferInfo;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createOrder(params: CreatePaymentOrderParams): Promise<PaymentOrderResult>;
}
