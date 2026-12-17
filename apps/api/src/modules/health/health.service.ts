import type { HealthDependencyCheck, HealthStatusResponse } from '@jobtrack/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';

const CHECK_TIMEOUT_MS = 2000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Dependency check timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err: unknown) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(JOBTRACK_QUEUES.REMINDERS) private readonly remindersQueue: Queue,
  ) {}

  async getHealth(): Promise<HealthStatusResponse> {
    const [database, redis] = await Promise.all([this.checkDatabase(), this.checkRedis()]);
    const status = database.status === 'up' && redis.status === 'up' ? 'ok' : 'degraded';

    return {
      status,
      timestamp: new Date().toISOString(),
      checks: { database, redis },
    };
  }

  private async checkDatabase(): Promise<HealthDependencyCheck> {
    const start = Date.now();
    try {
      await withTimeout(this.prisma.$queryRaw`SELECT 1`, CHECK_TIMEOUT_MS);
      return { status: 'up', latencyMs: Date.now() - start };
    } catch {
      return { status: 'down', latencyMs: Date.now() - start };
    }
  }

  private async checkRedis(): Promise<HealthDependencyCheck> {
    const start = Date.now();
    try {
      const client = (await withTimeout(
        this.remindersQueue.client,
        CHECK_TIMEOUT_MS,
      )) as unknown as {
        ping?: () => Promise<string>;
      };
      if (typeof client.ping !== 'function') {
        return { status: 'down', latencyMs: Date.now() - start };
      }
      const pong = await withTimeout(client.ping(), CHECK_TIMEOUT_MS);
      return {
        status: pong === 'PONG' ? 'up' : 'down',
        latencyMs: Date.now() - start,
      };
    } catch {
      return { status: 'down', latencyMs: Date.now() - start };
    }
  }
}
