import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PrismaService } from '../database/prisma.service';
import { RemindersService } from '../modules/reminders/reminders.service';
import { JOBTRACK_QUEUES } from '../queues/queue.constants';

@Processor(JOBTRACK_QUEUES.MAINTENANCE)
export class MaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  constructor(
    private readonly remindersService: RemindersService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name === 'reconstruct-reminders') {
      const count = await this.remindersService.reconstructOutstandingJobs();
      this.logger.log(`Maintenance reconstructed ${count} pending reminders`);
      return;
    }

    if (job.name === 'purge-read-notifications') {
      const cutoff = new Date(Date.now() - 90 * 86_400_000);
      const deleted = await this.prisma.notification.deleteMany({
        where: {
          readAt: { not: null, lt: cutoff },
        },
      });
      this.logger.log(`Maintenance purged ${deleted.count} read notifications older than 90d`);
    }
  }
}
