import { Module } from '@nestjs/common';

/**
 * Owner: Hưng Phan — docs/brd/03-traceability
 * UC-14..17: lots, production steps, corrections, QR. Routes: /seller/lots/*, /trace/{qrToken}.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [],
  providers: [],
})
export class TraceabilityModule {}
