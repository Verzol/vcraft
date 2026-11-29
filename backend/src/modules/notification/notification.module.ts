import { Module } from '@nestjs/common';
import { OutboxDispatcher } from './outbox.dispatcher';

/**
 * Owner: Hưng Phan — docs/brd/07-notification
 * UC-29: notification centre. Routes: /me/notifications/*. OutboxDispatcher turns events into notifications.
 */
@Module({
  providers: [OutboxDispatcher],
})
export class NotificationModule {}
