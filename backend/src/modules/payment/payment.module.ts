import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockPaymentGateway } from './mock-payment.gateway';
import { ZaloPayPaymentGateway } from './zalopay-payment.gateway';
import { PAYMENT_GATEWAY } from './payment-gateway.interface';

/**
 * Owner: Giang Tuấn Minh (UC-30..33, ZaloPay). Global so quotation (UC-20/22) can inject
 * PAYMENT_GATEWAY without importing the order module.
 */
@Global()
@Module({
  providers: [
    MockPaymentGateway,
    ZaloPayPaymentGateway,
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService, MockPaymentGateway, ZaloPayPaymentGateway],
      useFactory: (
        config: ConfigService,
        mock: MockPaymentGateway,
        zalopay: ZaloPayPaymentGateway,
      ) => (config.get<string>('PAYMENT_DRIVER', 'mock') === 'zalopay' ? zalopay : mock),
    },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class PaymentModule {}
