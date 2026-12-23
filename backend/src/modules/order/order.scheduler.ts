import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../jobs/scheduled-job.decorator';
import { OrderManagementService } from './order-management.service';
import { OrderPaymentService } from './order-payment.service';
import { RefundService } from './refund.service';

/** Background jobs of the order module. */
@Injectable()
export class OrderScheduler {
  constructor(
    private readonly payments: OrderPaymentService,
    private readonly orders: OrderManagementService,
    private readonly refunds: RefundService,
  ) {}

  /** UC-31 Alt-04 and Alt-14: poll open transactions, cancel unpaid online orders after 15 minutes. */
  @ScheduledJob({ name: 'order.cancel-unpaid-online', schedule: 'every-minute' })
  async cancelUnpaidOnline() {
    await this.payments.expireOverdue();
  }

  /** UC-33 Alt-20: poll open deposits, cancel custom orders past their deposit deadline. */
  @ScheduledJob({ name: 'order.expire-deposits', schedule: 'every-minute' })
  async expireDeposits() {
    await this.payments.expireDeposits();
  }

  /** UC-33 Alt-08: send due refunds, retrying 1 min → 5 min → 15 min → 1 h → 6 h (BR-11). */
  @ScheduledJob({ name: 'order.send-refunds', schedule: 'every-minute' })
  async sendRefunds() {
    await this.refunds.processDue();
  }

  /** UC-32 Alt-03: cancel orders the workshop did not confirm within 3 days. */
  @ScheduledJob({ name: 'order.expire-unconfirmed', schedule: 'every-15-minutes' })
  async expireUnconfirmed() {
    await this.orders.expireUnconfirmed();
  }

  /** UC-32 Alt-04: complete orders delivered 7 days ago that the buyer did not confirm. */
  @ScheduledJob({ name: 'order.auto-complete', schedule: 'daily-0200' })
  async autoComplete() {
    await this.orders.autoComplete();
  }
}
