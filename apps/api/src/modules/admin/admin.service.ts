import {
  AccountStatus,
  type AdminAuditLogItem,
  type AdminImportExportJobItem,
  type AdminNotificationLogItem,
  type AdminOverviewResponse,
  type AdminQueueSummaryItem,
  type AdminSystemConfigResponse,
  type AdminUserListItem,
  AuditAction,
  DEFAULT_JOB_SOURCES,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TIMEZONE,
  ImportExportStatus,
  ImportExportType,
  NotificationChannel,
  NotificationStatus,
  UserRole,
} from '@jobtrack/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { AuditService } from '../audit/audit.service';
import { HealthService } from '../health/health.service';
import type {
  AdminAuditLogsQueryDto,
  AdminPaginationQueryDto,
  AdminUsersQueryDto,
  UpdateUserStatusDto,
} from './dto/admin.dto';

const QUEUE_INSPECT_TIMEOUT_MS = 2000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Queue inspection timeout')), ms);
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

function isConfigured(val: string | undefined): boolean {
  if (!val) return false;
  const norm = val.trim().toLowerCase();
  return Boolean(norm) && !norm.startsWith('replace-with-') && norm !== 'changeme';
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly healthService: HealthService,
    private readonly configService: ConfigService,
    @InjectQueue(JOBTRACK_QUEUES.REMINDERS) private readonly remindersQueue: Queue,
    @InjectQueue(JOBTRACK_QUEUES.NOTIFICATIONS) private readonly notificationsQueue: Queue,
    @InjectQueue(JOBTRACK_QUEUES.MAINTENANCE) private readonly maintenanceQueue: Queue,
  ) {}

  async getOverview(): Promise<AdminOverviewResponse> {
    const [
      totalUsers,
      activeUsers,
      inactiveUsers,
      suspendedUsers,
      health,
      queues,
      totalNotifs,
      sentNotifs,
      failedNotifs,
      pendingNotifs,
      recentAuditRows,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { accountStatus: AccountStatus.ACTIVE } }),
      this.prisma.user.count({ where: { accountStatus: AccountStatus.INACTIVE } }),
      this.prisma.user.count({ where: { accountStatus: AccountStatus.SUSPENDED } }),
      this.healthService.getHealth(),
      this.getQueues(),
      this.prisma.notification.count(),
      this.prisma.notification.count({
        where: { status: { in: [NotificationStatus.SENT, NotificationStatus.READ] } },
      }),
      this.prisma.notification.count({ where: { status: NotificationStatus.FAILED } }),
      this.prisma.notification.count({ where: { status: NotificationStatus.PENDING } }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          actorUser: { select: { email: true } },
        },
      }),
    ]);

    const pendingJobs = queues.reduce((sum, q) => sum + q.waiting + q.delayed + q.active, 0);
    const failedJobs = queues.reduce((sum, q) => sum + q.failed, 0);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        inactive: inactiveUsers,
        suspended: suspendedUsers,
      },
      health,
      queues: { pendingJobs, failedJobs },
      notifications: {
        total: totalNotifs,
        sent: sentNotifs,
        failed: failedNotifs,
        pending: pendingNotifs,
      },
      recentAuditLogs: recentAuditRows.map((row) => ({
        id: row.id,
        actorUserId: row.actorUserId,
        actorEmail: row.actorUser?.email ?? null,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        outcome: row.outcome,
        ipAddress: row.ipAddress,
        metadata: (row.metadata as Record<string, unknown> | null) ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    };
  }

  async listUsers(query: AdminUsersQueryDto = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const where: Prisma.UserWhereInput = {
      ...(query.q?.trim() ? { email: { contains: query.q.trim(), mode: 'insensitive' } } : {}),
      ...(query.accountStatus ? { accountStatus: query.accountStatus } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        // Never project passwordHash or private Application.notes / jobDescription
        select: {
          id: true,
          email: true,
          role: true,
          accountStatus: true,
          timezone: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              applications: true,
              reminders: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    const interviewCounts = await Promise.all(
      rows.map((u) => this.prisma.interview.count({ where: { application: { userId: u.id } } })),
    );

    const items: AdminUserListItem[] = rows.map((u, idx) => ({
      id: u.id,
      email: u.email,
      role: u.role as unknown as UserRole,
      accountStatus: u.accountStatus as unknown as AccountStatus,
      timezone: u.timezone,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
      usage: {
        applicationsCount: u._count.applications,
        interviewsCount: interviewCounts[idx] ?? 0,
        remindersCount: u._count.reminders,
      },
    }));

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getUserById(id: string): Promise<AdminUserListItem> {
    const u = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
        accountStatus: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            applications: true,
            reminders: true,
          },
        },
      },
    });
    if (!u) {
      throw new NotFoundException('User not found');
    }

    const interviewsCount = await this.prisma.interview.count({
      where: { application: { userId: u.id } },
    });

    return {
      id: u.id,
      email: u.email,
      role: u.role as unknown as UserRole,
      accountStatus: u.accountStatus as unknown as AccountStatus,
      timezone: u.timezone,
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
      usage: {
        applicationsCount: u._count.applications,
        interviewsCount,
        remindersCount: u._count.reminders,
      },
    };
  }

  async updateUserStatus(
    actorUserId: string,
    targetUserId: string,
    dto: UpdateUserStatusDto,
  ): Promise<AdminUserListItem> {
    if (actorUserId === targetUserId && dto.accountStatus !== AccountStatus.ACTIVE) {
      throw new BadRequestException(
        'Administrators cannot suspend or deactivate their own account',
      );
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, accountStatus: true },
    });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: {
        accountStatus: dto.accountStatus,
        ...(dto.accountStatus !== AccountStatus.ACTIVE ? { tokenVersion: { increment: 1 } } : {}),
      },
      select: { id: true },
    });

    await this.auditService.log({
      actorUserId,
      action: AuditAction.USER_STATUS_CHANGED,
      entityType: 'User',
      entityId: targetUserId,
      metadata: {
        previousStatus: existing.accountStatus,
        newStatus: dto.accountStatus,
        reason: dto.reason ?? null,
      },
    });

    return this.getUserById(targetUserId);
  }

  async getAuditLogs(query: AdminAuditLogsQueryDto = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);
    const where: Prisma.AuditLogWhereInput = {
      ...(query.action?.trim() ? { action: query.action.trim() } : {}),
      ...(query.entityType?.trim() ? { entityType: query.entityType.trim() } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actorUser: { select: { email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const items: AdminAuditLogItem[] = rows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      actorEmail: row.actorUser?.email ?? null,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      outcome: row.outcome,
      ipAddress: row.ipAddress,
      metadata: (row.metadata as Record<string, unknown> | null) ?? null,
      createdAt: row.createdAt.toISOString(),
    }));

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  getSystemHealth() {
    return this.healthService.getHealth();
  }

  async getQueues(): Promise<AdminQueueSummaryItem[]> {
    const queues = [this.remindersQueue, this.notificationsQueue, this.maintenanceQueue];

    const summaries = await Promise.all(
      queues.map(async (queue): Promise<AdminQueueSummaryItem> => {
        try {
          const [counts, failedList] = await withTimeout(
            Promise.all([
              queue.getJobCounts('waiting', 'active', 'delayed', 'completed', 'failed'),
              queue.getFailed(0, 4),
            ]),
            QUEUE_INSPECT_TIMEOUT_MS,
          );

          return {
            name: queue.name,
            waiting: counts.waiting ?? 0,
            active: counts.active ?? 0,
            delayed: counts.delayed ?? 0,
            completed: counts.completed ?? 0,
            failed: counts.failed ?? 0,
            recentFailedJobs: failedList.map((job) => ({
              id: String(job.id ?? 'unknown'),
              name: job.name,
              failedReason: job.failedReason ? job.failedReason.slice(0, 200) : 'Unknown error',
              attemptsMade: job.attemptsMade,
              timestamp: job.timestamp ? new Date(job.timestamp).toISOString() : null,
            })),
          };
        } catch {
          return {
            name: queue.name,
            waiting: 0,
            active: 0,
            delayed: 0,
            completed: 0,
            failed: 0,
            recentFailedJobs: [],
          };
        }
      }),
    );

    return summaries;
  }

  async getNotificationLogs(query: AdminPaginationQueryDto = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);

    const [rows, total] = await Promise.all([
      this.prisma.notification.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        // Never expose full private notification message text in platform admin logs
        select: {
          id: true,
          userId: true,
          type: true,
          channel: true,
          status: true,
          readAt: true,
          createdAt: true,
          user: { select: { email: true } },
        },
      }),
      this.prisma.notification.count(),
    ]);

    const items: AdminNotificationLogItem[] = rows.map((n) => ({
      id: n.id,
      userId: n.userId,
      userEmail: n.user.email,
      type: n.type,
      channel: n.channel as unknown as NotificationChannel,
      status: n.status as unknown as NotificationStatus,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
    }));

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getImportExportJobs(query: AdminPaginationQueryDto = {}) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 25, 1), 100);

    const [rows, total] = await Promise.all([
      this.prisma.importExportJob.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { email: true } },
        },
      }),
      this.prisma.importExportJob.count(),
    ]);

    const items: AdminImportExportJobItem[] = rows.map((j) => ({
      id: j.id,
      userId: j.userId,
      userEmail: j.user.email,
      type: j.type as unknown as ImportExportType,
      status: j.status as unknown as ImportExportStatus,
      resultSummary: (j.resultSummary as Record<string, unknown> | null) ?? null,
      errorSummary: (j.errorSummary as Record<string, unknown> | null) ?? null,
      createdAt: j.createdAt.toISOString(),
      completedAt: j.completedAt ? j.completedAt.toISOString() : null,
    }));

    return {
      items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getConfig(): Promise<AdminSystemConfigResponse> {
    const systemStatusCount = await this.prisma.applicationStatus.count({
      where: { isSystem: true, isActive: true },
    });

    const smtpHost = this.configService.get<string>('email.smtpHost');
    const emailApiKey = this.configService.get<string>('email.apiKey');
    const vapidPub = this.configService.get<string>('vapid.publicKey');
    const vapidPriv = this.configService.get<string>('vapid.privateKey');

    return {
      publicRegistrationEnabled: Boolean(
        this.configService.get<boolean>('publicRegistrationEnabled'),
      ),
      defaultTimezone: this.configService.get<string>('timezone') ?? DEFAULT_TIMEZONE,
      defaultReminderSettings: {
        followUpAfterApplyDays: DEFAULT_REMINDER_SETTINGS.followUpAfterApplyDays,
        noResponseDays: DEFAULT_REMINDER_SETTINGS.noResponseDays,
        interviewReminderHoursBefore: [...DEFAULT_REMINDER_SETTINGS.interviewReminderHoursBefore],
      },
      systemStatusCount,
      defaultJobSourceNames: [...DEFAULT_JOB_SOURCES],
      emailConfigured: Boolean(smtpHost) || isConfigured(emailApiKey),
      webPushConfigured: isConfigured(vapidPub) && isConfigured(vapidPriv),
    };
  }
}
