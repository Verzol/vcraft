import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { CustomOrderCancelService } from './custom-order-cancel.service';
import { OrderCancelService } from './order-cancel.service';
import { OrderManagementService } from './order-management.service';
import { OrderPaymentService } from './order-payment.service';
import { OrdersController } from './orders.controller';
import { OrderScheduler } from './order.scheduler';
import { PaymentWebhookController } from './payment-webhook.controller';
import { RefundService } from './refund.service';

/**
 * Owner: Giang Tuấn Minh — docs/brd/08-order
 * UC-30..33: cart, checkout, orders, cancel & refund, payment webhooks. Routes: /cart/*, /checkout*, /orders/*, /payments/webhooks/{provider}. Put cron jobs in order.scheduler.ts with @ScheduledJob.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  imports: [AssetsModule],
  controllers: [CartController, CheckoutController, OrdersController, PaymentWebhookController],
  providers: [
    CartService,
    CheckoutService,
    OrderPaymentService,
    OrderManagementService,
    OrderCancelService,
    CustomOrderCancelService,
    RefundService,
    OrderScheduler,
  ],
  // UC-20 collects deposits through startDeposit.
  exports: [OrderPaymentService],
})
export class OrderModule {}
