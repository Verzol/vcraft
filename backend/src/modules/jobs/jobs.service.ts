import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { CronJob } from 'cron';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import {
  JOB_SCHEDULES,
  JobSchedule,
  SCHEDULED_JOB_KEY,
  ScheduledJobOptions,
} from './scheduled-job.decorator';

interface RegisteredJob extends ScheduledJobOptions {
  run: () => Promise<unknown>;
}

export interface JobResult {
  job: string;
  status: 'ok' | 'skipped' | 'failed';
  durationMs: number;
  error?: string;
}

/** Upper bound for one job run; the advisory lock is held inside a transaction for this long at most. */
const JOB_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Discovers every @ScheduledJob method at boot and runs it:
 * - SCHEDULER_MODE=inprocess → own cron timers (local dev);
 * - SCHEDULER_MODE=http → only when Cloud Scheduler calls InternalJobsController (Cloud Run);
 * - SCHEDULER_MODE=off → only on manual calls (tests).
 * A Postgres advisory lock per job guarantees a single concurrent run across all instances.
 */
@Injectable()
export class JobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private readonly jobs = new Map<string, RegisteredJob>();
  private readonly timers: CronJob[] = [];

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  onApplicationBootstrap() {
    this.discoverJobs();
    if (this.config.get('SCHEDULER_MODE', 'inprocess') === 'inprocess') {
      this.startInProcessTimers();
    }
  }

  onModuleDestroy() {
    this.timers.forEach((timer) => timer.stop());
  }

  list(): Array<ScheduledJobOptions & { cloudCron: string }> {
    return [...this.jobs.values()].map(({ name, schedule }) => ({
      name,
      schedule,
      cloudCron: JOB_SCHEDULES[schedule].cloudCron,
    }));
  }

  hasSchedule(schedule: string): schedule is JobSchedule {
    return schedule in JOB_SCHEDULES;
  }

  hasJob(name: string): boolean {
    return this.jobs.has(name);
  }

  async runSchedule(schedule: JobSchedule): Promise<JobResult[]> {
    const due = [...this.jobs.values()].filter((job) => job.schedule === schedule);
    const results: JobResult[] = [];
    for (const job of due) results.push(await this.runJob(job.name));
    return results;
  }

  async runJob(name: string): Promise<JobResult> {
    const job = this.jobs.get(name);
    if (!job)
      return {
        job: name,
        status: 'failed',
        durationMs: 0,
        error: 'unknown job',
      };

    const started = Date.now();
    try {
      const ran = await this.prisma.$transaction(
        async (tx) => {
          // Transaction-scoped lock: released automatically on commit, rollback or a dropped connection.
          const [{ locked }] = await tx.$queryRaw<Array<{ locked: boolean }>>`
            SELECT pg_try_advisory_xact_lock(hashtext(${`vcraft-job:${name}`})) AS locked`;
          if (!locked) return false;
          await job.run();
          return true;
        },
        { maxWait: 5_000, timeout: JOB_TIMEOUT_MS },
      );
      const result: JobResult = {
        job: name,
        status: ran ? 'ok' : 'skipped',
        durationMs: Date.now() - started,
      };
      if (!ran) this.logger.debug(`Job ${name} skipped: already running elsewhere`);
      return result;
    } catch (err) {
      const message = (err as Error).message;
      this.logger.error(`Job ${name} failed: ${message}`, (err as Error).stack);
      return {
        job: name,
        status: 'failed',
        durationMs: Date.now() - started,
        error: message,
      };
    }
  }

  private discoverJobs() {
    for (const wrapper of this.discovery.getProviders()) {
      const instance = wrapper.instance as Record<string, unknown> | undefined;
      if (!instance || typeof instance !== 'object' || !wrapper.isDependencyTreeStatic()) continue;
      const prototype = Object.getPrototypeOf(instance);
      for (const methodName of this.scanner.getAllMethodNames(prototype)) {
        const method = prototype[methodName] as (...args: unknown[]) => Promise<unknown>;
        const options = Reflect.getMetadata(SCHEDULED_JOB_KEY, method) as
          ScheduledJobOptions | undefined;
        if (!options) continue;
        if (this.jobs.has(options.name)) {
          throw new Error(`Duplicate @ScheduledJob name "${options.name}"`);
        }
        this.jobs.set(options.name, {
          ...options,
          run: () => method.call(instance),
        });
      }
    }
    this.logger.log(
      `Registered ${this.jobs.size} scheduled job(s): ${[...this.jobs.keys()].join(', ') || 'none'}`,
    );
  }

  private startInProcessTimers() {
    const timeZone = this.config.get<string>('APP_TIMEZONE', 'Asia/Ho_Chi_Minh');
    for (const schedule of Object.keys(JOB_SCHEDULES) as JobSchedule[]) {
      const hasJobs = [...this.jobs.values()].some((job) => job.schedule === schedule);
      if (!hasJobs) continue;
      const timer = CronJob.from({
        cronTime: JOB_SCHEDULES[schedule].inprocessCron,
        timeZone,
        start: true,
        waitForCompletion: true,
        onTick: async () => {
          await this.runSchedule(schedule);
        },
      });
      this.timers.push(timer);
    }
    this.logger.log(`In-process scheduler started (${this.timers.length} timer(s), ${timeZone})`);
  }
}
