import { SetMetadata } from '@nestjs/common';

/**
 * Cadences the platform runs. Each one is ONE Cloud Scheduler job in production, however many
 * @ScheduledJob methods use it, so adding a job never needs an infra change.
 */
export const JOB_SCHEDULES = {
  /** Outbox dispatch: every 10 s in-process, every 1 min from Cloud Scheduler. */
  outbox: { inprocessCron: '*/10 * * * * *', cloudCron: '* * * * *' },
  /** Payment expiry (15 min), refund retries. */
  'every-minute': { inprocessCron: '0 * * * * *', cloudCron: '* * * * *' },
  /** 72 h confirm, deposit due, RFQ / quote expiry and 24 h reminders. */
  'every-15-minutes': {
    inprocessCron: '0 */15 * * * *',
    cloudCron: '*/15 * * * *',
  },
  /** 7-day auto-complete, orphan asset cleanup. 02:00 in APP_TIMEZONE. */
  'daily-0200': { inprocessCron: '0 0 2 * * *', cloudCron: '0 2 * * *' },
} as const;

export type JobSchedule = keyof typeof JOB_SCHEDULES;

export interface ScheduledJobOptions {
  /** Unique, stable name, e.g. `order.cancel-unpaid-online`. Also the advisory-lock key. */
  name: string;
  schedule: JobSchedule;
}

export const SCHEDULED_JOB_KEY = 'vcraft:scheduled-job';

/**
 * Marks a provider method as a background job. The method must be idempotent: it can run late,
 * twice in a row, or be triggered manually. Only one instance runs at a time (advisory lock).
 *
 * @example
 *   @Injectable()
 *   export class OrderScheduler {
 *     @ScheduledJob({ name: 'order.cancel-unpaid-online', schedule: 'every-minute' })
 *     async cancelUnpaidOnline() { ... }
 *   }
 */
export const ScheduledJob = (options: ScheduledJobOptions) =>
  SetMetadata(SCHEDULED_JOB_KEY, options);
