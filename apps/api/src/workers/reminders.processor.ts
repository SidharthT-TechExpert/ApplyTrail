import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { NotificationsService } from '../modules/notifications/notifications.service';
import { JOBTRACK_QUEUES } from '../queues/queue.constants';

interface ReminderJobPayload {
  reminderId: string;
}

@Processor(JOBTRACK_QUEUES.REMINDERS)
export class RemindersProcessor extends WorkerHost {
  private readonly logger = new Logger(RemindersProcessor.name);

  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  async process(job: Job<ReminderJobPayload>): Promise<void> {
    if (job.name !== 'process-reminder' || !job.data?.reminderId) {
      return;
    }

    this.logger.debug(`Processing reminder job ${job.id} (${job.data.reminderId})`);
    await this.notificationsService.dispatchDueReminder(job.data.reminderId);
  }
}
