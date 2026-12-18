import { AccountStatus, UserRole } from '@jobtrack/shared';
import { getQueueToken } from '@nestjs/bullmq';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { AuditService } from '../audit/audit.service';
import { HealthService } from '../health/health.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';

describe('AdminModule', () => {
  const prisma = {
    user: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    interview: { count: jest.fn() },
    notification: { count: jest.fn(), findMany: jest.fn() },
    auditLog: { findMany: jest.fn(), count: jest.fn() },
    importExportJob: { findMany: jest.fn(), count: jest.fn() },
    applicationStatus: { count: jest.fn() },
  } as unknown as PrismaService;

  const auditService = { log: jest.fn().mockResolvedValue(undefined) };
  const healthService = {
    getHealth: jest.fn().mockResolvedValue({
      status: 'ok',
      timestamp: '2026-12-18T00:00:00.000Z',
      checks: { database: { status: 'up' }, redis: { status: 'up' } },
    }),
  };

  const mockQueue = (name: string) => ({
    name,
    getJobCounts: jest
      .fn()
      .mockResolvedValue({ waiting: 1, active: 0, delayed: 2, completed: 5, failed: 0 }),
    getFailed: jest.fn().mockResolvedValue([]),
  });

  let service: AdminService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        AdminService,
        { provide: PrismaService, useValue: prisma },
        { provide: AuditService, useValue: auditService },
        { provide: HealthService, useValue: healthService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => (key === 'timezone' ? 'Asia/Kolkata' : '')) },
        },
        {
          provide: getQueueToken(JOBTRACK_QUEUES.REMINDERS),
          useValue: mockQueue('jobtrack-reminders'),
        },
        {
          provide: getQueueToken(JOBTRACK_QUEUES.NOTIFICATIONS),
          useValue: mockQueue('jobtrack-notifications'),
        },
        {
          provide: getQueueToken(JOBTRACK_QUEUES.MAINTENANCE),
          useValue: mockQueue('jobtrack-maintenance'),
        },
      ],
    }).compile();
    service = moduleRef.get(AdminService);
  });

  it('requires UserRole.ADMIN on AdminController class metadata', () => {
    const roles = Reflect.getMetadata(ROLES_KEY, AdminController) as UserRole[] | undefined;
    expect(roles).toEqual([UserRole.ADMIN]);
  });

  it('prevents admins from suspending/deactivating themselves and logs status changes', async () => {
    await expect(
      service.updateUserStatus('admin-1', 'admin-1', { accountStatus: AccountStatus.SUSPENDED }),
    ).rejects.toThrow(BadRequestException);

    (prisma.user.findUnique as jest.Mock).mockResolvedValueOnce(null);
    await expect(
      service.updateUserStatus('admin-1', 'missing-user', {
        accountStatus: AccountStatus.SUSPENDED,
      }),
    ).rejects.toThrow(NotFoundException);

    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce({ id: 'user-2', accountStatus: AccountStatus.ACTIVE })
      .mockResolvedValueOnce({
        id: 'user-2',
        email: 'user2@example.com',
        role: UserRole.USER,
        accountStatus: AccountStatus.SUSPENDED,
        timezone: 'Asia/Kolkata',
        createdAt: new Date(),
        updatedAt: new Date(),
        _count: { applications: 3, reminders: 1 },
      });
    (prisma.user.update as jest.Mock).mockResolvedValue({ id: 'user-2' });
    (prisma.interview.count as jest.Mock).mockResolvedValue(2);

    const updated = await service.updateUserStatus('admin-1', 'user-2', {
      accountStatus: AccountStatus.SUSPENDED,
      reason: 'Policy check',
    });

    expect(updated.accountStatus).toBe(AccountStatus.SUSPENDED);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tokenVersion: { increment: 1 } }),
      }),
    );
    expect(auditService.log).toHaveBeenCalled();
  });

  it('protects private notification message contents in admin notification logs', async () => {
    (prisma.notification.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.notification.count as jest.Mock).mockResolvedValue(0);

    await service.getNotificationLogs({ page: 1, limit: 25 });
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.not.objectContaining({ message: true }),
      }),
    );
  });
});
