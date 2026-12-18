import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { NotificationsService } from '../modules/notifications/notifications.service';
import { JOBTRACK_QUEUES } from '../queues/queue.constants';

interface NotificationDeliveryPayload {
  notificationId: string;
  userId: string;
}

@Processor(JOBTRACK_QUEUES.NOTIFICATIONS)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  async process(job: Job<NotificationDeliveryPayload>): Promise<void> {
    if (!job.data?.notificationId || !job.data?.userId) {
      return;
    }

    this.logger.debug(`Delivering notification ${job.data.notificationId} via ${job.name}`);

    if (job.name === 'deliver-email') {
      await this.notificationsService.deliverEmail(job.data.notificationId, job.data.userId);
      return;
    }

    if (job.name === 'deliver-push') {
      await this.notificationsService.deliverBrowserPush(job.data.notificationId, job.data.userId);
    }
  }
}
