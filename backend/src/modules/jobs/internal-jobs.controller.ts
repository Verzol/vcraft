import { Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Public } from '../../common/decorators/auth.decorators';
import { BusinessException } from '../../common/exceptions/business.exception';
import { SysError } from '../../common/exceptions/error-codes';
import { JobsInvokerGuard } from './jobs-invoker.guard';
import { JobResult, JobsService } from './jobs.service';

/**
 * Entry point for Cloud Scheduler (SCHEDULER_MODE=http): one Scheduler job per cadence calls
 * POST /api/v1/internal/jobs/schedules/<cadence>. Also handy locally:
 *   curl -X POST http://localhost:3001/api/v1/internal/jobs/run/outbox.dispatch
 */
@ApiExcludeController()
@Public()
@UseGuards(JobsInvokerGuard)
@Controller('internal/jobs')
export class InternalJobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  list() {
    return { items: this.jobs.list() };
  }

  @Post('schedules/:schedule')
  @HttpCode(HttpStatus.OK)
  async runSchedule(@Param('schedule') schedule: string): Promise<{ results: JobResult[] }> {
    if (!this.jobs.hasSchedule(schedule)) throw notFound();
    return { results: await this.jobs.runSchedule(schedule) };
  }

  @Post('run/:name')
  @HttpCode(HttpStatus.OK)
  async runOne(@Param('name') name: string): Promise<JobResult> {
    if (!this.jobs.hasJob(name)) throw notFound();
    return this.jobs.runJob(name);
  }
}

function notFound() {
  return new BusinessException(
    SysError.NOT_FOUND,
    'Không tìm thấy tác vụ nền.',
    HttpStatus.NOT_FOUND,
  );
}
