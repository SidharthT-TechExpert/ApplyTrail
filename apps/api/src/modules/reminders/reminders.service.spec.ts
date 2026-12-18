import { ReminderStatus, ReminderType } from '@jobtrack/shared';
import { getQueueToken } from '@nestjs/bullmq';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { AuditService } from '../audit/audit.service';
import { RemindersService } from './reminders.service';

describe('RemindersService', () => {
  const prisma = {
    application: { findFirst: jest.fn() },
    interview: { findFirst: jest.fn() },
    reminder: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  } as unknown as PrismaService;

  const mockJobRemove = jest.fn().mockResolvedValue(undefined);
  const mockJobGetState = jest.fn().mockResolvedValue('completed');
  const mockQueue = {
    getJob: jest.fn(),
    add: jest.fn(),
  };

  let service: RemindersService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        RemindersService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue(undefined) } },
        { provide: getQueueToken(JOBTRACK_QUEUES.REMINDERS), useValue: mockQueue },
      ],
    }).compile();
    service = moduleRef.get(RemindersService);
  });

  const makeRow = (dueAt: Date, status = ReminderStatus.PENDING) => ({
    id: 'rem-1',
    userId: 'user-1',
    applicationId: 'app-1',
    interviewId: null,
    type: ReminderType.FOLLOW_UP,
    title: 'Follow up',
    message: null,
    dueAt,
    status,
    notifiedAt: null,
    completedAt: null,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    application: { jobTitle: 'Engineer', company: { name: 'Acme' } },
  });

  it('schedules versioned delayed BullMQ job when creating a reminder and enforces ownership', async () => {
    (prisma.application.findFirst as jest.Mock).mockResolvedValueOnce(null);
    await expect(
      service.create('other-user', {
        applicationId: 'app-1',
        type: ReminderType.FOLLOW_UP,
        title: 'Follow up',
        dueAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).rejects.toThrow(NotFoundException);

    const dueAt = new Date(Date.now() + 120_000);
    (prisma.application.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'app-1' });
    (prisma.reminder.create as jest.Mock).mockResolvedValue(makeRow(dueAt));
    mockQueue.getJob.mockResolvedValue(null);

    const res = await service.create('user-1', {
      applicationId: 'app-1',
      type: ReminderType.FOLLOW_UP,
      title: 'Follow up',
      dueAt: dueAt.toISOString(),
    });

    expect(res.id).toBe('rem-1');
    expect(mockQueue.add).toHaveBeenCalledWith(
      'process-reminder',
      { reminderId: 'rem-1', dueAtMs: dueAt.getTime() },
      expect.objectContaining({ jobId: `reminder:rem-1:${dueAt.getTime()}` }),
    );
  });

  it('resets notifiedAt and replaces previous BullMQ job on snooze and cancels job on complete', async () => {
    const oldDue = new Date(Date.now() + 60_000);
    const newDue = new Date(Date.now() + 300_000);
    (prisma.reminder.findFirst as jest.Mock).mockResolvedValue({ id: 'rem-1', dueAt: oldDue });
    (prisma.reminder.update as jest.Mock).mockResolvedValueOnce(
      makeRow(newDue, ReminderStatus.SNOOZED),
    );
    mockQueue.getJob
      .mockResolvedValueOnce({ getState: mockJobGetState, remove: mockJobRemove })
      .mockResolvedValue(null);

    await service.snooze('user-1', 'rem-1', { dueAt: newDue.toISOString() });
    expect(prisma.reminder.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ notifiedAt: null }),
      }),
    );
    expect(mockJobRemove).toHaveBeenCalledTimes(1);
    expect(mockQueue.add).toHaveBeenCalledWith(
      'process-reminder',
      { reminderId: 'rem-1', dueAtMs: newDue.getTime() },
      expect.objectContaining({ jobId: `reminder:rem-1:${newDue.getTime()}` }),
    );

    mockJobRemove.mockClear();
    mockQueue.getJob.mockResolvedValue({ getState: mockJobGetState, remove: mockJobRemove });
    (prisma.reminder.update as jest.Mock).mockResolvedValueOnce(
      makeRow(newDue, ReminderStatus.COMPLETED),
    );
    await service.complete('user-1', 'rem-1');
    expect(mockJobRemove).toHaveBeenCalled();
  });

  it('reconstructs only unnotified reminders for active applications from PostgreSQL', async () => {
    const future = new Date(Date.now() + 60_000);
    (prisma.reminder.findMany as jest.Mock).mockResolvedValue([{ id: 'rem-2', dueAt: future }]);
    mockQueue.getJob.mockResolvedValue(null);

    const count = await service.reconstructOutstandingJobs();
    expect(count).toBe(1);
    expect(prisma.reminder.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          notifiedAt: null,
          application: { deletedAt: null },
        }),
      }),
    );
    expect(mockQueue.add).toHaveBeenCalledWith(
      'process-reminder',
      { reminderId: 'rem-2', dueAtMs: future.getTime() },
      expect.objectContaining({ jobId: `reminder:rem-2:${future.getTime()}` }),
    );
  });
});
