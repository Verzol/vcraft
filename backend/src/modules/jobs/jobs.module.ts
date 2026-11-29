import { Global, Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { InternalJobsController } from './internal-jobs.controller';
import { JobsInvokerGuard } from './jobs-invoker.guard';
import { JobsService } from './jobs.service';

/** Runs every @ScheduledJob in the app. Feature modules only declare jobs; they never import this. */
@Global()
@Module({
  imports: [DiscoveryModule],
  controllers: [InternalJobsController],
  providers: [JobsService, JobsInvokerGuard],
  exports: [JobsService],
})
export class JobsModule {}
