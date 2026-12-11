import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { CartController } from './cart.controller';
import { CartService } from './cart.service';

/**
 * Owner: Giang Tuấn Minh — docs/brd/08-order
 * UC-30..33: cart, checkout, orders, cancel & refund, payment webhooks. Routes: /cart/*, /checkout*, /orders/*, /payments/webhooks/{provider}. Put cron jobs in order.scheduler.ts with @ScheduledJob.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  imports: [AssetsModule],
  controllers: [CartController],
  providers: [CartService],
})
export class OrderModule {}
