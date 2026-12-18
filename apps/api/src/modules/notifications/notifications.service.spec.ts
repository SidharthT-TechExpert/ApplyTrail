import {
  NotificationChannel,
  NotificationStatus,
  ReminderStatus,
  ReminderType,
} from '@jobtrack/shared';
import { getQueueToken } from '@nestjs/bullmq';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { RedisService } from '../../redis/redis.service';
import { ListNotificationsQueryDto } from './dto/notifications.dto';
import { NotificationsService } from './notifications.service';

describe('NotificationsService', () => {
  const txMock = {
    reminder: { updateMany: jest.fn() },
    notification: { create: jest.fn() },
  };

  const prisma = {
    $transaction: jest.fn((cb: (tx: typeof txMock) => unknown) => cb(txMock)),
    notification: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    pushSubscription: {
      upsert: jest.fn(),
      deleteMany: jest.fn(),
      findMany: jest.fn(),
    },
    reminder: {
      findUnique: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
    },
  } as unknown as PrismaService;

  const redis = {
    setNxEx: jest.fn(),
    del: jest.fn().mockResolvedValue(1),
  } as unknown as RedisService;

  const config = {
    get: jest.fn(),
  } as unknown as ConfigService;

  const mockQueue = {
    add: jest.fn(),
  };

  let service: NotificationsService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PrismaService, useValue: prisma },
        { provide: RedisService, useValue: redis },
        { provide: ConfigService, useValue: config },
        { provide: getQueueToken(JOBTRACK_QUEUES.NOTIFICATIONS), useValue: mockQueue },
      ],
    }).compile();
    service = moduleRef.get(NotificationsService);
  });

  it('coerces ?unreadOnly=false properly in ListNotificationsQueryDto', () => {
    const falsy = plainToInstance(ListNotificationsQueryDto, { unreadOnly: 'false' });
    const truthy = plainToInstance(ListNotificationsQueryDto, { unreadOnly: 'true' });
    expect(falsy.unreadOnly).toBe(false);
    expect(truthy.unreadOnly).toBe(true);
  });

  it('rejects private/localhost push subscription endpoints including bracketed IPv6 and .localhost', async () => {
    await expect(
      service.registerPushSubscription('user-1', {
        endpoint: 'https://127.0.0.1/push',
        publicKey: 'pub',
        authKey: 'auth',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.registerPushSubscription('user-1', {
        endpoint: 'https://[::1]/push',
        publicKey: 'pub',
        authKey: 'auth',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.registerPushSubscription('user-1', {
        endpoint: 'https://push.localhost/sub',
        publicKey: 'pub',
        authKey: 'auth',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('atomically claims notifiedAt in DB so duplicate worker executions never replay', async () => {
    const dueAt = new Date(Date.now() - 1000);
    (prisma.reminder.findUnique as jest.Mock).mockResolvedValue({
      id: 'rem-1',
      userId: 'user-1',
      type: ReminderType.FOLLOW_UP,
      title: 'Follow up Acme',
      message: 'Check in with recruiter',
      dueAt,
      notifiedAt: null,
      status: ReminderStatus.PENDING,
      application: { deletedAt: null, jobTitle: 'Backend Engineer', company: { name: 'Acme' } },
      user: {
        id: 'user-1',
        email: 'owner@example.com',
        preference: {
          notificationPreferences: { inApp: true, email: true, browserPush: false },
        },
      },
    });
    (redis.setNxEx as jest.Mock).mockResolvedValue(true);
    txMock.reminder.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    txMock.notification.create
      .mockResolvedValueOnce({ id: 'notif-inapp' })
      .mockResolvedValueOnce({ id: 'notif-email' });

    await service.dispatchDueReminder('rem-1');
    await service.dispatchDueReminder('rem-1');

    expect(txMock.notification.create).toHaveBeenCalledTimes(2);
    expect(txMock.notification.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          channel: NotificationChannel.IN_APP,
          status: NotificationStatus.SENT,
        }),
      }),
    );
    expect(mockQueue.add).toHaveBeenCalledTimes(1);
    expect(mockQueue.add).toHaveBeenCalledWith(
      'deliver-email',
      { notificationId: 'notif-email', userId: 'user-1' },
      { jobId: 'notif-email:notif-email' },
    );
    expect(redis.del).toHaveBeenCalledTimes(2);
  });

  it('enforces userId ownership when marking a notification read', async () => {
    (prisma.notification.findFirst as jest.Mock).mockResolvedValue(null);
    await expect(service.markRead('other-user', 'notif-1')).rejects.toThrow(NotFoundException);
  });
});
