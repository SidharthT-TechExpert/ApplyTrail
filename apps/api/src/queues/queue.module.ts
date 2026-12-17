import { BullModule } from '@nestjs/bullmq';
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DEFAULT_BULLMQ_JOB_OPTIONS, JOBTRACK_QUEUES } from './queue.constants';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        connection: {
          url: configService.getOrThrow<string>('redisUrl'),
          maxRetriesPerRequest: null,
        },
        defaultJobOptions: DEFAULT_BULLMQ_JOB_OPTIONS,
      }),
    }),
    BullModule.registerQueue(
      { name: JOBTRACK_QUEUES.REMINDERS },
      { name: JOBTRACK_QUEUES.NOTIFICATIONS },
      { name: JOBTRACK_QUEUES.MAINTENANCE },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
