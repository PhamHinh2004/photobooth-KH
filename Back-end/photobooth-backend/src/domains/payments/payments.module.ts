import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from './entities/payment.entity';
import { Refund } from './entities/refund.entity';
import { PaymentGatewayService } from './payment-gateway.service';
import { SePayService } from './providers/sepay.service';
import { ZaloPayService } from './providers/zalopay.service';

@Module({
  imports: [TypeOrmModule.forFeature([Payment, Refund])],
  providers: [SePayService, ZaloPayService, PaymentGatewayService],
  exports: [TypeOrmModule, SePayService, ZaloPayService, PaymentGatewayService],
})
export class PaymentsModule {}
