import { InjectQueue } from '@nestjs/bullmq';
import { Logger, Module, type OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import type { Queue } from 'bullmq';
import configuration from '../config/configuration';
import { validateEnvironment } from '../config/env.validation';
import { DatabaseModule } from '../database/database.module';
import { AuditModule } from '../modules/audit/audit.module';
import { NotificationsModule } from '../modules/notifications/notifications.module';
import { RemindersModule } from '../modules/reminders/reminders.module';
import { RemindersService } from '../modules/reminders/reminders.service';
import { JOBTRACK_QUEUES } from '../queues/queue.constants';
import { QueueModule } from '../queues/queue.module';
import { RedisModule } from '../redis/redis.module';
import { MaintenanceProcessor } from './maintenance.processor';
import { NotificationsProcessor } from './notifications.processor';
import { RemindersProcessor } from './reminders.processor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate: validateEnvironment,
    }),
    DatabaseModule,
    RedisModule,
    QueueModule,
    AuditModule,
    RemindersModule,
    NotificationsModule,
  ],
  providers: [RemindersProcessor, NotificationsProcessor, MaintenanceProcessor],
})
export class WorkerModule implements OnModuleInit {
  private readonly logger = new Logger(WorkerModule.name);

  constructor(
    private readonly remindersService: RemindersService,
    @InjectQueue(JOBTRACK_QUEUES.MAINTENANCE) private readonly maintenanceQueue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      const scheduled = await this.remindersService.reconstructOutstandingJobs();
      this.logger.log(`Reconstructed ${scheduled} outstanding reminder jobs from PostgreSQL`);

      await this.maintenanceQueue.upsertJobScheduler(
        'daily-reminder-reconciliation',
        { every: 60 * 60 * 1000 },
        { name: 'reconstruct-reminders', data: {} },
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unknown initialization error';
      this.logger.warn(`Deferred worker startup reconciliation: ${msg}`);
    }
  }
}
