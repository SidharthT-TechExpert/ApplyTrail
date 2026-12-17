import { getQueueToken } from '@nestjs/bullmq';
import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  const mockQueryRaw = jest.fn();
  const mockPing = jest.fn();
  let controller: HealthController;

  beforeEach(async () => {
    mockQueryRaw.mockReset();
    mockPing.mockReset();

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        HealthService,
        {
          provide: PrismaService,
          useValue: { $queryRaw: mockQueryRaw },
        },
        {
          provide: getQueueToken(JOBTRACK_QUEUES.REMINDERS),
          useValue: { client: Promise.resolve({ ping: mockPing }) },
        },
      ],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  it('returns ok status when database and redis are up', async () => {
    mockQueryRaw.mockResolvedValue([{ '?column?': 1 }]);
    mockPing.mockResolvedValue('PONG');
    const mockRes = { status: jest.fn() } as unknown as Response;

    const result = await controller.check(mockRes);

    expect(result.status).toBe('ok');
    expect(result.checks.database.status).toBe('up');
    expect(result.checks.redis.status).toBe('up');
    expect(mockRes.status).not.toHaveBeenCalled();
  });

  it('returns degraded and 503 without leaking connection details when database fails', async () => {
    mockQueryRaw.mockRejectedValue(new Error('postgres://secret:pass@db.neon.tech/app down'));
    mockPing.mockResolvedValue('PONG');
    const mockRes = { status: jest.fn() } as unknown as Response;

    const result = await controller.check(mockRes);

    expect(result.status).toBe('degraded');
    expect(result.checks.database.status).toBe('down');
    expect(result.checks.redis.status).toBe('up');
    expect(mockRes.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(JSON.stringify(result)).not.toContain('postgres://');
  });

  it('returns degraded and 503 when redis fails', async () => {
    mockQueryRaw.mockResolvedValue([{ '?column?': 1 }]);
    mockPing.mockRejectedValue(new Error('ECONNREFUSED'));
    const mockRes = { status: jest.fn() } as unknown as Response;

    const result = await controller.check(mockRes);

    expect(result.status).toBe('degraded');
    expect(result.checks.database.status).toBe('up');
    expect(result.checks.redis.status).toBe('down');
    expect(mockRes.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
  });
});
