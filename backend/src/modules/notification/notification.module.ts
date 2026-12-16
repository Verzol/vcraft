import { Module } from '@nestjs/common';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';
import { OutboxDispatcher } from './outbox.dispatcher';

/**
 * Owner: Hưng Phan — docs/brd/07-notification
 * UC-29: notification centre. Routes: /me/notifications/*. OutboxDispatcher turns events into notifications.
 */
@Module({
  controllers: [NotificationController],
  providers: [NotificationService, OutboxDispatcher],
})
export class NotificationModule {}
