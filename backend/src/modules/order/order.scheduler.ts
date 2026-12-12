import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';
import { OrderPaymentService } from './order-payment.service';

/** Background jobs of the order module. */
@Injectable()
export class OrderScheduler {
  constructor(private readonly payments: OrderPaymentService) {}

  /** UC-31 Alt-04 and Alt-14: poll open transactions, cancel unpaid online orders after 15 minutes. */
  @ScheduledJob({ name: 'order.cancel-unpaid-online', schedule: 'every-minute' })
  async cancelUnpaidOnline() {
    await this.payments.expireOverdue();
  }
}
