import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MockPaymentGateway } from './mock-payment.gateway';
import { PAYMENT_GATEWAY } from './payment-gateway.interface';

/**
 * Owner: Giang Tuấn Minh (UC-30..33, ZaloPay). Global so quotation (UC-20/22) can inject
 * PAYMENT_GATEWAY without importing the order module.
 */
@Global()
@Module({
  providers: [
    MockPaymentGateway,
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService, MockPaymentGateway],
      useFactory: (config: ConfigService, mock: MockPaymentGateway) => {
        const driver = config.get<string>('PAYMENT_DRIVER', 'mock');
        if (driver === 'mock') return mock;
        throw new Error(
          `PAYMENT_DRIVER=${driver} is not implemented yet (ZaloPay lands in Phase 2)`,
        );
      },
    },
  ],
  exports: [PAYMENT_GATEWAY],
})
export class PaymentModule {}
