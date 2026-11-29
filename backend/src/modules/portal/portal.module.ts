import { Module } from '@nestjs/common';

/**
 * Owner: Giang Tuấn Minh (UC-34) · Lê Chi (UC-35) — docs/brd/09-portal
 * UC-34..35: admin accounts & permissions, read-only transaction monitoring. Routes: /admin/admins/*, /admin/monitor/*.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [],
  providers: [],
})
export class PortalModule {}
