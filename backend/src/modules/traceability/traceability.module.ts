import { Module } from '@nestjs/common';
import { LogbookController } from './logbook.controller';
import { LogbookService } from './logbook.service';
import { LotsController } from './lots.controller';
import { LotsService } from './lots.service';

/**
 * Owner: Hưng Phan — docs/brd/03-traceability
 * UC-14..17: lots, production steps, corrections, QR. Routes: /seller/lots/*, /trace/{qrToken}.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [LotsController, LogbookController],
  providers: [LotsService, LogbookService],
})
export class TraceabilityModule {}
