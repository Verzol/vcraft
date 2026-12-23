import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { OrderModule } from '../order/order.module';
import { CustomOrdersController } from './custom-orders.controller';
import { CustomOrdersScheduler } from './custom-orders.scheduler';
import { CustomOrdersService } from './custom-orders.service';
import { InvitationsService } from './invitations.service';
import { OrderJournalService } from './order-journal.service';
import { QuotationScheduler } from './quotation.scheduler';
import { RfqEvents } from './rfq-events';
import { RfqReadService } from './rfq-read.service';
import { InvitationsController, RfqController } from './rfq.controller';
import { RfqService } from './rfq.service';

/**
 * Owner: Hưng Phan — docs/brd/04-quotation
 * UC-18..24: RFQs, sealed quotes, custom orders. Routes: /rfqs/*, /seller/invitations/*, /quotes/*, /custom-orders/*. Put cron jobs in quotation.scheduler.ts with @ScheduledJob.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  imports: [AssetsModule, OrderModule],
  controllers: [RfqController, InvitationsController, CustomOrdersController],
  providers: [
    RfqEvents,
    RfqReadService,
    RfqService,
    InvitationsService,
    QuotationScheduler,
    CustomOrdersService,
    OrderJournalService,
    CustomOrdersScheduler,
  ],
})
export class QuotationModule {}
