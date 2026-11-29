import { Module } from '@nestjs/common';

/**
 * Owner: Hưng Phan — docs/brd/04-quotation
 * UC-18..24: RFQs, sealed quotes, custom orders. Routes: /rfqs/*, /seller/invitations/*, /quotes/*, /custom-orders/*. Put cron jobs in quotation.scheduler.ts with @ScheduledJob.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [],
  providers: [],
})
export class QuotationModule {}
