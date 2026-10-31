import { registerAs } from '@nestjs/config';

export default registerAs('momo', () => ({
  partnerCode: process.env.MOMO_PARTNER_CODE ?? 'MOMO',
  accessKey: process.env.MOMO_ACCESS_KEY ?? 'F8BBA842ECF85',
  secretKey: process.env.MOMO_SECRET_KEY ?? 'K951B6PE1waDMi640xX0qPDp5hxMKhia',
  apiEndpoint: process.env.MOMO_ENDPOINT ?? 'https://test-payment.momo.vn/v2/gateway/api/create',
  refundEndpoint: process.env.MOMO_REFUND_ENDPOINT ?? 'https://test-payment.momo.vn/v2/gateway/api/refund',
  queryEndpoint: process.env.MOMO_QUERY_ENDPOINT ?? 'https://test-payment.momo.vn/v2/gateway/api/query',
  redirectUrl: process.env.MOMO_REDIRECT_URL ?? 'http://localhost:5173/booking/payment-result',
  ipnUrl: process.env.MOMO_IPN_URL ?? 'http://localhost:3000/api/v1/bookings/payment/momo-ipn',
}));
