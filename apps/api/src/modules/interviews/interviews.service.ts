import {
  AuditAction,
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_TIMEZONE,
  type InterviewItem,
  InterviewOutcome,
  type InterviewType,
  ReminderStatus,
  ReminderType,
} from '@jobtrack/shared';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  InterviewOutcome as PrismaInterviewOutcome,
  InterviewType as PrismaInterviewType,
  Prisma,
} from '@prisma/client';
import { isValidTimeZone } from '../../common/utils/network.util';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RemindersService } from '../reminders/reminders.service';
import type {
  CreateInterviewDto,
  ListInterviewsQueryDto,
  UpdateInterviewDto,
} from './dto/interviews.dto';

const INTERVIEW_INCLUDE = {
  application: {
    select: {
      jobTitle: true,
      company: { select: { name: true } },
    },
  },
} satisfies Prisma.InterviewInclude;

type InterviewRow = Prisma.InterviewGetPayload<{ include: typeof INTERVIEW_INCLUDE }>;

function mapInterview(row: InterviewRow): InterviewItem {
  return {
    id: row.id,
    applicationId: row.applicationId,
    companyName: row.application.company.name,
    jobTitle: row.application.jobTitle,
    roundName: row.roundName,
    interviewType: row.interviewType as unknown as InterviewType,
    scheduledAt: row.scheduledAt.toISOString(),
    durationMinutes: row.durationMinutes,
    timezone: row.timezone,
    meetingUrl: row.meetingUrl,
    interviewerName: row.interviewerName,
    interviewerDetails: row.interviewerDetails,
    preparationNotes: row.preparationNotes,
    questionsToPrepare: row.questionsToPrepare,
    outcome: row.outcome as unknown as InterviewOutcome,
    feedback: row.feedback,
    followUpNotes: row.followUpNotes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class InterviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly remindersService: RemindersService,
  ) {}

  async list(userId: string, query: ListInterviewsQueryDto = {}): Promise<InterviewItem[]> {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 100, 1), 100);
    const rows = await this.prisma.interview.findMany({
      where: {
        application: { userId, deletedAt: null },
        ...(query.applicationId ? { applicationId: query.applicationId } : {}),
        ...(query.outcome ? { outcome: query.outcome as unknown as PrismaInterviewOutcome } : {}),
        ...(query.from || query.to
          ? {
              scheduledAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      include: INTERVIEW_INCLUDE,
      orderBy: [{ scheduledAt: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    });

    return rows.map(mapInterview);
  }

  async getById(userId: string, id: string): Promise<InterviewItem> {
    const row = await this.prisma.interview.findFirst({
      where: { id, application: { userId, deletedAt: null } },
      include: INTERVIEW_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Interview not found');
    }
    return mapInterview(row);
  }

  private async getInterviewReminderHours(userId: string): Promise<number[]> {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { notificationPreferences: true },
    });
    const raw = (pref?.notificationPreferences ?? {}) as Record<string, unknown>;
    if (Array.isArray(raw.interviewReminderHoursBefore)) {
      const valid = raw.interviewReminderHoursBefore.filter(
        (h): h is number => typeof h === 'number' && Number.isFinite(h) && h >= 1 && h <= 168,
      );
      if (valid.length > 0) {
        return [...new Set(valid)].sort((a, b) => b - a);
      }
    }
    return [...DEFAULT_REMINDER_SETTINGS.interviewReminderHoursBefore];
  }

  private async scheduleInterviewReminders(userId: string, interview: InterviewRow): Promise<void> {
    const nowMs = Date.now();
    const scheduledMs = interview.scheduledAt.getTime();
    if (
      (interview.outcome !== InterviewOutcome.UPCOMING &&
        interview.outcome !== InterviewOutcome.PENDING) ||
      scheduledMs <= nowMs
    ) {
      return;
    }

    const hoursList = await this.getInterviewReminderHours(userId);
    for (const hours of hoursList) {
      const dueAt = new Date(scheduledMs - hours * 3_600_000);
      if (dueAt.getTime() <= nowMs) {
        continue;
      }
      const reminderType = hours >= 12 ? ReminderType.INTERVIEW_24H : ReminderType.INTERVIEW_1H;
      const reminder = await this.prisma.reminder.create({
        data: {
          userId,
          applicationId: interview.applicationId,
          interviewId: interview.id,
          type: reminderType,
          title: `Interview in ${hours}h: ${interview.roundName} at ${interview.application.company.name}`,
          message: `${interview.application.jobTitle} (${interview.roundName})`,
          dueAt,
          status: ReminderStatus.PENDING,
          notifiedAt: null,
        },
        select: { id: true, dueAt: true },
      });
      await this.remindersService.enqueueReminderJob(reminder.id, reminder.dueAt);
    }
  }

  private async cancelInterviewReminders(userId: string, interviewId: string): Promise<void> {
    const pending = await this.prisma.reminder.findMany({
      where: {
        userId,
        interviewId,
        status: { in: [ReminderStatus.PENDING, ReminderStatus.SNOOZED] },
      },
      select: { id: true, dueAt: true },
    });

    for (const item of pending) {
      await this.remindersService.cancelReminderJob(item.id, item.dueAt);
    }

    if (pending.length > 0) {
      await this.prisma.reminder.updateMany({
        where: { id: { in: pending.map((r) => r.id) } },
        data: { status: ReminderStatus.CANCELLED },
      });
    }
  }

  async create(userId: string, dto: CreateInterviewDto): Promise<InterviewItem> {
    const tz = dto.timezone?.trim() || DEFAULT_TIMEZONE;
    if (!isValidTimeZone(tz)) {
      throw new BadRequestException('Invalid IANA timezone');
    }

    const app = await this.prisma.application.findFirst({
      where: { id: dto.applicationId, userId, deletedAt: null },
      select: { id: true },
    });
    if (!app) {
      throw new NotFoundException('Application not found');
    }

    const created = await this.prisma.interview.create({
      data: {
        applicationId: dto.applicationId,
        roundName: dto.roundName.trim(),
        interviewType: dto.interviewType as unknown as PrismaInterviewType,
        scheduledAt: new Date(dto.scheduledAt),
        durationMinutes: dto.durationMinutes ?? 60,
        timezone: tz,
        meetingUrl: dto.meetingUrl?.trim() || null,
        interviewerName: dto.interviewerName?.trim() || null,
        interviewerDetails: dto.interviewerDetails?.trim() || null,
        preparationNotes: dto.preparationNotes ?? null,
        questionsToPrepare: dto.questionsToPrepare ?? null,
        outcome: (dto.outcome ?? InterviewOutcome.UPCOMING) as unknown as PrismaInterviewOutcome,
        feedback: dto.feedback ?? null,
        followUpNotes: dto.followUpNotes ?? null,
      },
      include: INTERVIEW_INCLUDE,
    });

    await this.scheduleInterviewReminders(userId, created);

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.INTERVIEW_CREATED,
      entityType: 'Interview',
      entityId: created.id,
      metadata: { applicationId: created.applicationId, interviewType: created.interviewType },
    });

    return mapInterview(created);
  }

  async update(userId: string, id: string, dto: UpdateInterviewDto): Promise<InterviewItem> {
    if (dto.timezone !== undefined) {
      const candidateTz = dto.timezone.trim() || DEFAULT_TIMEZONE;
      if (!isValidTimeZone(candidateTz)) {
        throw new BadRequestException('Invalid IANA timezone');
      }
    }

    const existing = await this.prisma.interview.findFirst({
      where: { id, application: { userId, deletedAt: null } },
      select: { id: true, scheduledAt: true, outcome: true },
    });
    if (!existing) {
      throw new NotFoundException('Interview not found');
    }

    const updated = await this.prisma.interview.update({
      where: { id },
      data: {
        ...(typeof dto.roundName === 'string' && dto.roundName.trim()
          ? { roundName: dto.roundName.trim() }
          : {}),
        ...(dto.interviewType !== undefined
          ? { interviewType: dto.interviewType as unknown as PrismaInterviewType }
          : {}),
        ...(dto.scheduledAt !== undefined ? { scheduledAt: new Date(dto.scheduledAt) } : {}),
        ...(dto.durationMinutes !== undefined ? { durationMinutes: dto.durationMinutes } : {}),
        ...(dto.timezone !== undefined
          ? { timezone: dto.timezone.trim() || DEFAULT_TIMEZONE }
          : {}),
        ...(dto.meetingUrl !== undefined ? { meetingUrl: dto.meetingUrl?.trim() || null } : {}),
        ...(dto.interviewerName !== undefined
          ? { interviewerName: dto.interviewerName?.trim() || null }
          : {}),
        ...(dto.interviewerDetails !== undefined
          ? { interviewerDetails: dto.interviewerDetails?.trim() || null }
          : {}),
        ...(dto.preparationNotes !== undefined ? { preparationNotes: dto.preparationNotes } : {}),
        ...(dto.questionsToPrepare !== undefined
          ? { questionsToPrepare: dto.questionsToPrepare }
          : {}),
        ...(dto.outcome !== undefined
          ? { outcome: dto.outcome as unknown as PrismaInterviewOutcome }
          : {}),
        ...(dto.feedback !== undefined ? { feedback: dto.feedback } : {}),
        ...(dto.followUpNotes !== undefined ? { followUpNotes: dto.followUpNotes } : {}),
      },
      include: INTERVIEW_INCLUDE,
    });

    const scheduleChanged = updated.scheduledAt.getTime() !== existing.scheduledAt.getTime();
    const outcomeChanged = updated.outcome !== existing.outcome;
    if (scheduleChanged || outcomeChanged) {
      await this.cancelInterviewReminders(userId, updated.id);
      await this.scheduleInterviewReminders(userId, updated);
    }

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.INTERVIEW_UPDATED,
      entityType: 'Interview',
      entityId: updated.id,
      metadata: { outcome: updated.outcome },
    });

    return mapInterview(updated);
  }

  async remove(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.interview.findFirst({
      where: { id, application: { userId } },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Interview not found');
    }

    await this.cancelInterviewReminders(userId, id);
    await this.prisma.interview.delete({ where: { id } });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.INTERVIEW_DELETED,
      entityType: 'Interview',
      entityId: id,
    });
  }
}
