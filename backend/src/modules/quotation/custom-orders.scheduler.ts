import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';
import { CustomOrdersService } from './custom-orders.service';

@Injectable()
export class CustomOrdersScheduler {
  constructor(private readonly orders: CustomOrdersService) {}

  /** UC-22 Alt-02: full seven days since delivery, independent of the offline balance. */
  @ScheduledJob({ name: 'quotation.auto-complete', schedule: 'daily-0200' })
  async autoComplete() {
    await this.orders.autoComplete();
  }
}
