import { Module } from '@nestjs/common';
import { AssetsModule } from '../assets/assets.module';
import { AdminApplicationsController } from './admin-applications.controller';
import { AdminApplicationsService } from './admin-applications.service';
import { AdminCertificatesService } from './admin-certificates.service';
import {
  AdminCertificatesController,
  AdminShopChangesController,
} from './admin-moderation.controller';
import { AdminShopChangesService } from './admin-shop-changes.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MeController } from './me.controller';
import { ProfileService } from './profile.service';
import { SellerApplicationController } from './seller-application.controller';
import { SellerApplicationService } from './seller-application.service';

/**
 * Owner: Giang Tuấn Minh — docs/brd/01-account
 * UC-01..05: seller application & moderation, register, login, profile. Routes: /auth/*, /me/*, /admin/applications|shop-changes|certificates/*.
 */
@Module({
  imports: [AssetsModule],
  controllers: [
    AuthController,
    MeController,
    SellerApplicationController,
    AdminApplicationsController,
    AdminShopChangesController,
    AdminCertificatesController,
  ],
  providers: [
    AuthService,
    ProfileService,
    SellerApplicationService,
    AdminApplicationsService,
    AdminShopChangesService,
    AdminCertificatesService,
  ],
})
export class AccountModule {}
