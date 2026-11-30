import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { MeController } from './me.controller';
import { ProfileService } from './profile.service';

/**
 * Owner: Giang Tuấn Minh — docs/brd/01-account
 * UC-01..05: seller application & moderation, register, login, profile. Routes: /auth/*, /me/*, /admin/applications|shop-changes|certificates/*.
 */
@Module({
  controllers: [AuthController, MeController],
  providers: [AuthService, ProfileService],
})
export class AccountModule {}
