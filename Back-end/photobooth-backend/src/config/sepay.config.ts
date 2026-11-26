import { registerAs } from '@nestjs/config';

const parseOptionalNumber = (raw: string | undefined, fallback: number): number => {
  if (raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export default registerAs('sepay', () => ({
  /** Cổng thanh toán đang kích hoạt: 'sepay' | 'zalopay' */
  activeProvider: (process.env.PAYMENT_PROVIDER || 'sepay').trim().toLowerCase(),

  /** Mã ngân hàng VietQR (ACB = Ngân hàng TMCP Á Châu) */
  bankCode: (process.env.SEPAY_BANK_CODE || 'ACB').trim().toUpperCase(),

  /** Tên hiển thị ngân hàng */
  bankName: process.env.SEPAY_BANK_NAME || 'ACB - Ngân hàng TMCP Á Châu',

  /**
   * Số tài khoản nhận tiền hiển thị trên VietQR.
   * LƯU Ý ACB CÁ NHÂN: SePay chỉ đồng bộ biến động tiền vào qua Tài khoản ảo (VA).
   */
  accountNumber: (process.env.SEPAY_ACCOUNT_NUMBER || 'LOCSPAY000342537').trim(),

  /** Tên chủ tài khoản ACB */
  accountName: (process.env.SEPAY_ACCOUNT_NAME || 'DUONG THE KHANH').trim(),

  /** Tiền tố mã thanh toán (chỉ gồm chữ & số viết liền không dấu, khớp cấu hình trên SePay) */
  orderPrefix: (process.env.SEPAY_ORDER_PREFIX || 'KH')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, ''),

  /** Template ảnh VietQR của SePay: compact | compact2 | qronly */
  qrTemplate: (process.env.SEPAY_QR_TEMPLATE || 'compact').trim(),

  /** Base URL tạo ảnh VietQR của SePay */
  qrBaseUrl: (process.env.SEPAY_QR_BASE_URL || 'https://qr.sepay.vn/img').trim(),

  /** API Key xác thực Header "Authorization: Apikey <KEY>" từ Webhook SePay */
  webhookApiKey: (process.env.SEPAY_WEBHOOK_API_KEY || '').trim(),

  /** Public HTTPS URL nhận Webhook từ SePay (dùng để hiển thị trong Admin Merchant) */
  webhookUrl: (
    process.env.SEPAY_WEBHOOK_URL ||
    'https://photobooth-kh-api.duckdns.org/api/v1/bookings/payment/sepay-webhook'
  ).trim(),

  /**
   * Hardcode tạm thời 1.000đ cho chức năng Booking ở đợt deploy 1 để kiểm thử thanh toán thật.
   * Sang đợt deploy 2: đặt SEPAY_BOOKING_AMOUNT_OVERRIDE=0 trong .env (hoặc đổi default về 0)
   * để hệ thống thu đúng tổng số tiền thực tế của đơn booking.
   */
  bookingAmountOverride: parseOptionalNumber(process.env.SEPAY_BOOKING_AMOUNT_OVERRIDE, 1000),
}));
