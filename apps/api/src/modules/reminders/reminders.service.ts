import { AuditAction, type ReminderItem, ReminderStatus, ReminderType } from '@jobtrack/shared';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type {
  Prisma,
  ReminderStatus as PrismaReminderStatus,
  ReminderType as PrismaReminderType,
} from '@prisma/client';
import type { Queue } from 'bullmq';
import { PrismaService } from '../../database/prisma.service';
import { JOBTRACK_QUEUES } from '../../queues/queue.constants';
import { AuditService } from '../audit/audit.service';
import type {
  CreateReminderDto,
  ListRemindersQueryDto,
  SnoozeReminderDto,
  UpdateReminderDto,
} from './dto/reminders.dto';

const REMINDER_INCLUDE = {
  application: {
    select: {
      jobTitle: true,
      company: { select: { name: true } },
    },
  },
} satisfies Prisma.ReminderInclude;

type ReminderRow = Prisma.ReminderGetPayload<{ include: typeof REMINDER_INCLUDE }>;

function mapReminder(row: ReminderRow): ReminderItem {
  return {
    id: row.id,
    applicationId: row.applicationId,
    interviewId: row.interviewId,
    companyName: row.application.company.name,
    jobTitle: row.application.jobTitle,
    type: row.type as unknown as ReminderType,
    title: row.title,
    message: row.message,
    dueAt: row.dueAt.toISOString(),
    status: row.status as unknown as ReminderStatus,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildReminderJobId(reminderId: string, dueAt: Date): string {
  return `reminder:${reminderId}:${dueAt.getTime()}`;
}

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    @InjectQueue(JOBTRACK_QUEUES.REMINDERS) private readonly remindersQueue: Queue,
  ) {}

  async list(userId: string, query: ListRemindersQueryDto = {}): Promise<ReminderItem[]> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 100);
    const rows = await this.prisma.reminder.findMany({
      where: {
        userId,
        application: { deletedAt: null },
        ...(query.applicationId ? { applicationId: query.applicationId } : {}),
        ...(query.status ? { status: query.status as unknown as PrismaReminderStatus } : {}),
      },
      include: REMINDER_INCLUDE,
      orderBy: [{ dueAt: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    });
    return rows.map(mapReminder);
  }

  async create(userId: string, dto: CreateReminderDto): Promise<ReminderItem> {
    const app = await this.prisma.application.findFirst({
      where: { id: dto.applicationId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!app) {
      throw new NotFoundException('Application not found');
    }

    if (dto.interviewId) {
      const interview = await this.prisma.interview.findFirst({
        where: { id: dto.interviewId, applicationId: dto.applicationId },
        select: { id: true },
      });
      if (!interview) {
        throw new NotFoundException('Interview not found for this application');
      }
    }

    const created = await this.prisma.reminder.create({
      data: {
        userId,
        applicationId: dto.applicationId,
        interviewId: dto.interviewId ?? null,
        type: dto.type as unknown as PrismaReminderType,
        title: dto.title.trim(),
        message: dto.message?.trim() || null,
        dueAt: new Date(dto.dueAt),
        status: ReminderStatus.PENDING,
        notifiedAt: null,
      },
      include: REMINDER_INCLUDE,
    });

    await this.enqueueReminderJob(created.id, created.dueAt);

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.REMINDER_CREATED,
      entityType: 'Reminder',
      entityId: created.id,
      metadata: { type: created.type },
    });

    return mapReminder(created);
  }

  async update(userId: string, id: string, dto: UpdateReminderDto): Promise<ReminderItem> {
    const existing = await this.prisma.reminder.findFirst({
      where: { id, userId },
      select: { id: true, dueAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Reminder not found');
    }

    const nextDue = dto.dueAt !== undefined ? new Date(dto.dueAt) : undefined;
    const dueChanged = Boolean(nextDue && nextDue.getTime() !== existing.dueAt.getTime());

    const updated = await this.prisma.reminder.update({
      where: { id },
      data: {
        ...(dto.type !== undefined ? { type: dto.type as unknown as PrismaReminderType } : {}),
        ...(typeof dto.title === 'string' && dto.title.trim() ? { title: dto.title.trim() } : {}),
        ...(dto.message !== undefined
          ? { message: typeof dto.message === 'string' ? dto.message.trim() || null : null }
          : {}),
        ...(nextDue ? { dueAt: nextDue } : {}),
        ...(dueChanged ? { notifiedAt: null } : {}),
        ...(dto.status !== undefined
          ? {
              status: dto.status as unknown as PrismaReminderStatus,
              completedAt: dto.status === ReminderStatus.COMPLETED ? new Date() : null,
            }
          : {}),
      },
      include: REMINDER_INCLUDE,
    });

    if (dueChanged || updated.status !== ReminderStatus.PENDING) {
      await this.cancelReminderJob(existing.id, existing.dueAt);
    }

    if (updated.status === ReminderStatus.PENDING || updated.status === ReminderStatus.SNOOZED) {
      await this.enqueueReminderJob(updated.id, updated.dueAt);
    } else {
      await this.cancelReminderJob(updated.id, updated.dueAt);
    }

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.REMINDER_UPDATED,
      entityType: 'Reminder',
      entityId: id,
    });

    return mapReminder(updated);
  }

  async complete(userId: string, id: string): Promise<ReminderItem> {
    const existing = await this.prisma.reminder.findFirst({
      where: { id, userId },
      select: { id: true, dueAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Reminder not found');
    }

    const updated = await this.prisma.reminder.update({
      where: { id },
      data: {
        status: ReminderStatus.COMPLETED,
        completedAt: new Date(),
      },
      include: REMINDER_INCLUDE,
    });

    await this.cancelReminderJob(id, existing.dueAt);
    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.REMINDER_COMPLETED,
      entityType: 'Reminder',
      entityId: id,
    });

    return mapReminder(updated);
  }

  async snooze(userId: string, id: string, dto: SnoozeReminderDto): Promise<ReminderItem> {
    const existing = await this.prisma.reminder.findFirst({
      where: { id, userId },
      select: { id: true, dueAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Reminder not found');
    }

    const updated = await this.prisma.reminder.update({
      where: { id },
      data: {
        status: ReminderStatus.SNOOZED,
        dueAt: new Date(dto.dueAt),
        notifiedAt: null,
        completedAt: null,
      },
      include: REMINDER_INCLUDE,
    });

    await this.cancelReminderJob(existing.id, existing.dueAt);
    await this.enqueueReminderJob(updated.id, updated.dueAt);
    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.REMINDER_SNOOZED,
      entityType: 'Reminder',
      entityId: id,
    });

    return mapReminder(updated);
  }

  async remove(userId: string, id: string): Promise<{ success: boolean }> {
    const existing = await this.prisma.reminder.findFirst({
      where: { id, userId },
      select: { id: true, dueAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Reminder not found');
    }

    await this.cancelReminderJob(id, existing.dueAt);
    await this.prisma.reminder.delete({ where: { id } });
    return { success: true };
  }

  async enqueueReminderJob(reminderId: string, dueAt: Date): Promise<void> {
    const jobId = buildReminderJobId(reminderId, dueAt);
    const existingJob = await this.remindersQueue.getJob(jobId);
    if (existingJob) {
      const state = await existingJob.getState().catch(() => null);
      if (state === 'delayed' || state === 'waiting' || state === 'active') {
        return;
      }
      await existingJob.remove().catch(() => undefined);
    }

    const delay = Math.max(0, dueAt.getTime() - Date.now());
    await this.remindersQueue.add(
      'process-reminder',
      { reminderId, dueAtMs: dueAt.getTime() },
      { jobId, delay },
    );
  }

  async cancelReminderJob(reminderId: string, dueAt?: Date): Promise<void> {
    const jobIds = dueAt
      ? [buildReminderJobId(reminderId, dueAt), `reminder:${reminderId}`]
      : [`reminder:${reminderId}`];

    for (const jobId of jobIds) {
      try {
        const existingJob = await this.remindersQueue.getJob(jobId);
        if (existingJob) {
          const state = await existingJob.getState().catch(() => null);
          if (state !== 'active') {
            await existingJob.remove();
          }
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to cancel reminder job ${jobId}: ${msg}`);
      }
    }
  }

  async reconstructOutstandingJobs(): Promise<number> {
    const pending = await this.prisma.reminder.findMany({
      where: {
        status: { in: [ReminderStatus.PENDING, ReminderStatus.SNOOZED] },
        notifiedAt: null,
        application: { deletedAt: null },
      },
      select: { id: true, dueAt: true },
    });

    let scheduled = 0;
    for (const item of pending) {
      try {
        await this.enqueueReminderJob(item.id, item.dueAt);
        scheduled += 1;
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Failed to reconstruct reminder job ${item.id}: ${msg}`);
      }
    }

    return scheduled;
  }
}
