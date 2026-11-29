import { Module } from '@nestjs/common';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AuthCoreModule } from './common/auth/auth-core.module';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { RbacGuard } from './common/guards/rbac.guard';
import { SessionAuthGuard } from './common/guards/session-auth.guard';
import { IdempotencyInterceptor } from './common/interceptors/idempotency.interceptor';
import { validateEnv } from './config/env.validation';
import { OutboxModule } from './infrastructure/outbox/outbox.module';
import { PrismaModule } from './infrastructure/prisma/prisma.module';
import { StorageModule } from './infrastructure/storage/storage.module';
import { AccountModule } from './modules/account/account.module';
import { AssetsModule } from './modules/assets/assets.module';
import { DevModule, isDevModuleEnabled } from './modules/dev/dev.module';
import { HealthModule } from './modules/health/health.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { NewsModule } from './modules/news/news.module';
import { NotificationModule } from './modules/notification/notification.module';
import { OrderModule } from './modules/order/order.module';
import { PaymentModule } from './modules/payment/payment.module';
import { PortalModule } from './modules/portal/portal.module';
import { QuotationModule } from './modules/quotation/quotation.module';
import { ShowcaseModule } from './modules/showcase/showcase.module';
import { TraceabilityModule } from './modules/traceability/traceability.module';
import { VillageMapModule } from './modules/village-map/village-map.module';

/**
 * Every feature module is registered here once, so nobody needs to edit this file again:
 * add controllers and providers inside your own module instead.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),

    // Infrastructure (global)
    PrismaModule,
    StorageModule,
    OutboxModule,
    AuthCoreModule,
    JobsModule,
    PaymentModule,

    // Platform
    HealthModule,
    AssetsModule,
    ConditionalModule.registerWhen(DevModule, isDevModuleEnabled),

    // Features — one module per BRD group (docs/brd/01..09)
    AccountModule,
    ShowcaseModule,
    TraceabilityModule,
    QuotationModule,
    VillageMapModule,
    NewsModule,
    NotificationModule,
    OrderModule,
    PortalModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalHttpExceptionFilter },
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: RbacGuard },
    { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
  ],
})
export class AppModule {}
