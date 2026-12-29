import { Module } from '@nestjs/common';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminAccountsService } from './admin-accounts.service';
import { DemoController } from './demo.controller';
import { DemoService } from './demo.service';

/**
 * Owner: Giang Tuấn Minh (UC-34) · Lê Chi (UC-35) — docs/brd/09-portal
 * UC-34..35: admin accounts & permissions, read-only transaction monitoring. Routes: /admin/admins/*, /admin/monitor/*,
 * /admin/demo/*.
 *
 * Registered in AppModule already: add controllers/providers here, never edit app.module.ts.
 */
@Module({
  controllers: [AdminAccountsController, DemoController],
  providers: [AdminAccountsService, DemoService],
})
export class PortalModule {}
