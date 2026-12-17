import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './workers/worker.module';

async function bootstrapWorker(): Promise<void> {
  const logger = new Logger('JobTrackWorker');
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
  logger.log('JobTrack background worker initialized and listening for BullMQ jobs');
}

void bootstrapWorker();
