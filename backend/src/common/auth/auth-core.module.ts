import { Global, Module } from '@nestjs/common';
import { SessionService } from './session.service';

/** Session primitives shared by the global guard, the dev login and the account module (UC-03/04/05/34). */
@Global()
@Module({
  providers: [SessionService],
  exports: [SessionService],
})
export class AuthCoreModule {}
