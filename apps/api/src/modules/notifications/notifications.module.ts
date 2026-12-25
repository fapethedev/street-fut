import { Module } from '@nestjs/common';
import { NotificationDispatchWorker } from './notification-dispatch.worker.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsRepository,
    NotificationsService,
    NotificationDispatchWorker,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
