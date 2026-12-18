import { InterviewOutcome, InterviewType, ReminderType } from '@jobtrack/shared';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RemindersService } from '../reminders/reminders.service';
import { InterviewsService } from './interviews.service';

describe('InterviewsService', () => {
  const prisma = {
    application: { findFirst: jest.fn() },
    userPreference: { findUnique: jest.fn() },
    interview: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    reminder: {
      create: jest.fn(),
      findMany: jest.fn(),
      updateMany: jest.fn(),
    },
  } as unknown as PrismaService;

  const remindersService = {
    enqueueReminderJob: jest.fn().mockResolvedValue(undefined),
    cancelReminderJob: jest.fn().mockResolvedValue(undefined),
  } as unknown as RemindersService;

  let service: InterviewsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        InterviewsService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue(undefined) } },
        { provide: RemindersService, useValue: remindersService },
      ],
    }).compile();
    service = moduleRef.get(InterviewsService);
  });

  it('rejects invalid IANA timezones and unowned applications', async () => {
    await expect(
      service.create('user-1', {
        applicationId: 'app-1',
        roundName: 'Tech Round',
        interviewType: InterviewType.TECHNICAL,
        timezone: 'Invalid/Zone_Name',
        scheduledAt: new Date(Date.now() + 48 * 3_600_000).toISOString(),
      }),
    ).rejects.toThrow(BadRequestException);

    (prisma.application.findFirst as jest.Mock).mockResolvedValueOnce(null);
    await expect(
      service.create('other-user', {
        applicationId: 'app-1',
        roundName: 'Tech Round',
        interviewType: InterviewType.TECHNICAL,
        scheduledAt: new Date(Date.now() + 48 * 3_600_000).toISOString(),
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('creates 24h and 1h reminders when scheduling a future interview', async () => {
    const scheduledAt = new Date(Date.now() + 48 * 3_600_000);
    (prisma.application.findFirst as jest.Mock).mockResolvedValueOnce({ id: 'app-1' });
    (prisma.interview.create as jest.Mock).mockResolvedValue({
      id: 'int-1',
      applicationId: 'app-1',
      roundName: 'Technical Round',
      interviewType: InterviewType.TECHNICAL,
      scheduledAt,
      durationMinutes: 60,
      timezone: 'Asia/Kolkata',
      meetingUrl: 'https://meet.example.com/room',
      interviewerName: 'Ada',
      interviewerDetails: null,
      preparationNotes: null,
      questionsToPrepare: null,
      outcome: InterviewOutcome.UPCOMING,
      feedback: null,
      followUpNotes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      application: { jobTitle: 'Backend Engineer', company: { name: 'Acme' } },
    });
    (prisma.userPreference.findUnique as jest.Mock).mockResolvedValue({
      notificationPreferences: { interviewReminderHoursBefore: [24, 1] },
    });
    (prisma.reminder.create as jest.Mock)
      .mockResolvedValueOnce({
        id: 'rem-24h',
        dueAt: new Date(scheduledAt.getTime() - 24 * 3_600_000),
      })
      .mockResolvedValueOnce({ id: 'rem-1h', dueAt: new Date(scheduledAt.getTime() - 3_600_000) });

    const created = await service.create('user-1', {
      applicationId: 'app-1',
      roundName: 'Technical Round',
      interviewType: InterviewType.TECHNICAL,
      scheduledAt: scheduledAt.toISOString(),
    });

    expect(created.id).toBe('int-1');
    expect(prisma.reminder.create).toHaveBeenCalledTimes(2);
    expect(prisma.reminder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: ReminderType.INTERVIEW_24H }),
      }),
    );
    expect(prisma.reminder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: ReminderType.INTERVIEW_1H }),
      }),
    );
    expect(remindersService.enqueueReminderJob).toHaveBeenCalledTimes(2);
  });

  it('cancels pending reminder jobs when deleting an interview', async () => {
    const d1 = new Date('2026-12-20T10:00:00Z');
    const d2 = new Date('2026-12-21T09:00:00Z');
    (prisma.interview.findFirst as jest.Mock).mockResolvedValue({ id: 'int-1' });
    (prisma.reminder.findMany as jest.Mock).mockResolvedValue([
      { id: 'rem-1', dueAt: d1 },
      { id: 'rem-2', dueAt: d2 },
    ]);

    await service.remove('user-1', 'int-1');
    expect(remindersService.cancelReminderJob).toHaveBeenCalledWith('rem-1', d1);
    expect(remindersService.cancelReminderJob).toHaveBeenCalledWith('rem-2', d2);
    expect(prisma.interview.delete).toHaveBeenCalledWith({ where: { id: 'int-1' } });
  });
});
