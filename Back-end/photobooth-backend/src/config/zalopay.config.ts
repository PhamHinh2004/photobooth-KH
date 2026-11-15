import { registerAs } from '@nestjs/config';

export default registerAs('zalopay', () => ({
  appId: parseInt(process.env.ZALOPAY_APP_ID || '553', 10),
  key1: process.env.ZALOPAY_KEY1 || '9phuAOYhan4urywHTh0ndEXiV3pKHr5Q',
  key2: process.env.ZALOPAY_KEY2 || 'Iyz2habzyr7AG8SgvoBCbKwKi3UzlLi3',
  endpoint: process.env.ZALOPAY_ENDPOINT || 'https://sb-openapi.zalopay.vn/v2/create',
  queryEndpoint: process.env.ZALOPAY_QUERY_ENDPOINT || 'https://sb-openapi.zalopay.vn/v2/query',
  refundEndpoint: process.env.ZALOPAY_REFUND_ENDPOINT || 'https://sb-openapi.zalopay.vn/v2/refund',
  redirectUrl: process.env.ZALOPAY_REDIRECT_URL || 'http://localhost:5173/booking/payment-result',
  callbackUrl:
    process.env.ZALOPAY_CALLBACK_URL ||
    'https://thicken-deduct-dime.ngrok-free.dev/api/v1/bookings/payment/zalopay-callback',
}));

