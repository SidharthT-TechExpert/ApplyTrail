import { randomUUID } from 'node:crypto';
import {
  type ApplicationDetail,
  type ApplicationDuplicateMatch,
  type ApplicationListItem,
  AuditAction,
  type ExtractJobUrlResponse,
  type PaginatedResponse,
  ReminderStatus,
  ReminderType,
  type SavedApplicationView,
} from '@jobtrack/shared';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  EmploymentType as PrismaEmploymentType,
  Prisma,
  Priority as PrismaPriority,
  WorkMode as PrismaWorkMode,
} from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { ApplicationStatusesService } from '../application-statuses/application-statuses.service';
import { AuditService } from '../audit/audit.service';
import { CompaniesService } from '../companies/companies.service';
import { JobSourcesService } from '../job-sources/job-sources.service';
import {
  APPLICATION_DETAIL_INCLUDE,
  APPLICATION_LIST_INCLUDE,
  mapApplicationDetail,
  mapApplicationListItem,
} from './application-mapper';
import type {
  CheckDuplicatesDto,
  CreateApplicationDto,
  CreateSavedViewDto,
  ListApplicationsQueryDto,
  UpdateApplicationDto,
  UpdateApplicationStatusDto,
} from './dto/applications.dto';
import { UrlExtractorService } from './url-extractor.service';

export function canonicalizeJobUrl(rawUrl?: string | null): string | null {
  if (!rawUrl?.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl.trim());
    const trackingPrefixes = ['utm_', 'fbclid', 'gclid', 'ref', 'trk', 'source'];
    for (const key of [...parsed.searchParams.keys()]) {
      if (trackingPrefixes.some((p) => key.toLowerCase().startsWith(p))) {
        parsed.searchParams.delete(key);
      }
    }
    parsed.hash = '';
    parsed.hostname = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    parsed.pathname = pathname;
    return parsed.toString();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly companiesService: CompaniesService,
    private readonly jobSourcesService: JobSourcesService,
    private readonly statusesService: ApplicationStatusesService,
    private readonly urlExtractor: UrlExtractorService,
    private readonly auditService: AuditService,
  ) {}

  async findDuplicates(
    userId: string,
    input: { companyName?: string; jobTitle?: string; jobUrl?: string | null },
  ): Promise<ApplicationDuplicateMatch[]> {
    const canonical = canonicalizeJobUrl(input.jobUrl);
    const orConditions: Prisma.ApplicationWhereInput[] = [];

    if (canonical) {
      orConditions.push({ canonicalJobUrl: canonical });
    }
    if (input.companyName?.trim() && input.jobTitle?.trim()) {
      orConditions.push({
        AND: [
          { company: { name: { equals: input.companyName.trim(), mode: 'insensitive' } } },
          { jobTitle: { equals: input.jobTitle.trim(), mode: 'insensitive' } },
        ],
      });
    }

    if (orConditions.length === 0) {
      return [];
    }

    const matches = await this.prisma.application.findMany({
      where: {
        userId,
        deletedAt: null,
        OR: orConditions,
      },
      take: 10,
      select: {
        id: true,
        jobTitle: true,
        jobUrl: true,
        canonicalJobUrl: true,
        appliedAt: true,
        company: { select: { name: true } },
        currentStatus: { select: { name: true } },
      },
    });

    return matches.map((row) => ({
      id: row.id,
      companyName: row.company.name,
      jobTitle: row.jobTitle,
      jobUrl: row.jobUrl,
      appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
      statusName: row.currentStatus.name,
      matchReason:
        canonical && row.canonicalJobUrl === canonical ? 'canonical_url' : 'company_and_title',
    }));
  }

  async checkDuplicates(
    userId: string,
    dto: CheckDuplicatesDto,
  ): Promise<ApplicationDuplicateMatch[]> {
    return this.findDuplicates(userId, dto);
  }

  async extractUrl(userId: string, rawUrl: string): Promise<ExtractJobUrlResponse> {
    const result = await this.urlExtractor.extractFromUrl(rawUrl);
    const duplicates = await this.findDuplicates(userId, {
      companyName: result.draft.companyName ?? undefined,
      jobTitle: result.draft.jobTitle ?? undefined,
      jobUrl: result.draft.jobUrl,
    });
    return { ...result, duplicates };
  }

  async list(
    userId: string,
    query: ListApplicationsQueryDto,
  ): Promise<PaginatedResponse<ApplicationListItem>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;

    const where: Prisma.ApplicationWhereInput = { userId };

    if (query.archiveState === 'archived') {
      where.archivedAt = { not: null };
      where.deletedAt = null;
    } else if (query.archiveState === 'trashed') {
      where.deletedAt = { not: null };
    } else if (query.archiveState !== 'all') {
      where.archivedAt = null;
      where.deletedAt = null;
    }

    if (query.q?.trim()) {
      const term = query.q.trim();
      where.OR = [
        { jobTitle: { contains: term, mode: 'insensitive' } },
        { location: { contains: term, mode: 'insensitive' } },
        { jobUrl: { contains: term, mode: 'insensitive' } },
        { notes: { contains: term, mode: 'insensitive' } },
        { company: { name: { contains: term, mode: 'insensitive' } } },
      ];
    }

    if (query.statusId) where.currentStatusId = query.statusId;
    if (query.statusCategory) where.currentStatus = { category: query.statusCategory };
    if (query.jobSourceId) where.jobSourceId = query.jobSourceId;
    if (query.workMode) where.workMode = query.workMode as unknown as PrismaWorkMode;
    if (query.employmentType) {
      where.employmentType = query.employmentType as unknown as PrismaEmploymentType;
    }
    if (query.priority) where.priority = query.priority as unknown as PrismaPriority;
    if (query.tagId) where.tags = { some: { tagId: query.tagId } };
    if (query.salaryMin !== undefined) where.salaryMax = { gte: query.salaryMin };
    if (query.salaryMax !== undefined) where.salaryMin = { lte: query.salaryMax };

    if (query.appliedFrom || query.appliedTo) {
      where.appliedAt = {
        ...(query.appliedFrom ? { gte: new Date(query.appliedFrom) } : {}),
        ...(query.appliedTo ? { lte: new Date(query.appliedTo) } : {}),
      };
    }

    if (query.updatedFrom || query.updatedTo) {
      where.updatedAt = {
        ...(query.updatedFrom ? { gte: new Date(query.updatedFrom) } : {}),
        ...(query.updatedTo ? { lte: new Date(query.updatedTo) } : {}),
      };
    }

    if (query.followUpDue) {
      where.reminders = {
        some: {
          status: ReminderStatus.PENDING,
          dueAt: { lte: new Date() },
        },
      };
    }

    const sortBy = query.sortBy ?? 'updatedAt';
    const sortOrder = query.sortOrder ?? 'desc';

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.application.findMany({
        where,
        include: APPLICATION_LIST_INCLUDE,
        orderBy: { [sortBy]: sortOrder },
        skip,
        take: limit,
      }),
      this.prisma.application.count({ where }),
    ]);

    return {
      items: rows.map(mapApplicationListItem),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getById(userId: string, id: string): Promise<ApplicationDetail> {
    const row = await this.prisma.application.findFirst({
      where: { id, userId },
      include: APPLICATION_DETAIL_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Application not found');
    }
    return mapApplicationDetail(row);
  }

  async create(userId: string, dto: CreateApplicationDto): Promise<ApplicationDetail> {
    if (
      dto.salaryMin !== undefined &&
      dto.salaryMax !== undefined &&
      dto.salaryMin > dto.salaryMax
    ) {
      throw new BadRequestException('Minimum salary cannot exceed maximum salary');
    }

    const targetStatus = await this.statusesService.resolveAccessibleStatus(
      userId,
      dto.currentStatusId,
    );

    if (dto.jobSourceId) {
      const source = await this.prisma.jobSource.findFirst({
        where: { id: dto.jobSourceId, userId },
        select: { id: true },
      });
      if (!source) {
        throw new NotFoundException('Selected job source not found');
      }
    }

    const uniqueTagIds = dto.tagIds ? [...new Set(dto.tagIds)] : [];
    if (uniqueTagIds.length > 0) {
      const ownedTagCount = await this.prisma.tag.count({
        where: { id: { in: uniqueTagIds }, userId },
      });
      if (ownedTagCount !== uniqueTagIds.length) {
        throw new NotFoundException('One or more selected tags were not found');
      }
    }

    const now = new Date();
    const appliedAt = dto.appliedAt
      ? new Date(dto.appliedAt)
      : targetStatus.slug !== 'interested-saved'
        ? now
        : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const company = await this.companiesService.findOrCreateByName(tx, userId, {
        name: dto.companyName,
        website: dto.companyWebsite,
        location: dto.companyLocation ?? dto.location,
      });

      let resolvedSourceId = dto.jobSourceId ?? null;
      if (!resolvedSourceId && dto.jobSourceName?.trim()) {
        resolvedSourceId = await this.jobSourcesService.findOrCreateByName(
          tx,
          userId,
          dto.jobSourceName,
        );
      }

      const app = await tx.application.create({
        data: {
          userId,
          companyId: company.id,
          jobTitle: dto.jobTitle.trim(),
          jobUrl: dto.jobUrl?.trim() || null,
          canonicalJobUrl: canonicalizeJobUrl(dto.jobUrl),
          location: dto.location?.trim() || null,
          workMode: (dto.workMode as unknown as PrismaWorkMode) ?? null,
          employmentType: (dto.employmentType as unknown as PrismaEmploymentType) ?? null,
          salaryMin: dto.salaryMin ?? null,
          salaryMax: dto.salaryMax ?? null,
          salaryCurrency: dto.salaryCurrency?.trim().toUpperCase() || null,
          experienceLevel: dto.experienceLevel?.trim() || null,
          jobDescription: dto.jobDescription?.trim() || null,
          jobSourceId: resolvedSourceId,
          currentStatusId: targetStatus.id,
          appliedAt,
          priority: (dto.priority as unknown as PrismaPriority) ?? 'MEDIUM',
          notes: dto.notes ?? null,
          statusChangedAt: now,
          ...(uniqueTagIds.length > 0
            ? {
                tags: {
                  create: uniqueTagIds.map((tagId) => ({ tagId })),
                },
              }
            : {}),
        },
        select: { id: true },
      });

      await tx.applicationStatusHistory.create({
        data: {
          applicationId: app.id,
          previousStatusId: null,
          newStatusId: targetStatus.id,
          changedByUserId: userId,
          notes: 'Initial application status recorded',
          changedAt: now,
        },
      });

      if (dto.followUpAt) {
        await tx.reminder.create({
          data: {
            userId,
            applicationId: app.id,
            type: ReminderType.FOLLOW_UP,
            title: `Follow up: ${dto.jobTitle.trim()} at ${company.name}`,
            dueAt: new Date(dto.followUpAt),
            status: ReminderStatus.PENDING,
          },
        });
      }

      return tx.application.findUniqueOrThrow({
        where: { id: app.id },
        include: APPLICATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.APPLICATION_CREATED,
      entityType: 'Application',
      entityId: created.id,
      metadata: { status: targetStatus.slug },
    });

    return mapApplicationDetail(created);
  }

  async update(userId: string, id: string, dto: UpdateApplicationDto): Promise<ApplicationDetail> {
    const existing = await this.prisma.application.findFirst({
      where: { id, userId },
      select: { id: true, salaryMin: true, salaryMax: true },
    });
    if (!existing) {
      throw new NotFoundException('Application not found');
    }

    const nextMin = dto.salaryMin !== undefined ? dto.salaryMin : existing.salaryMin;
    const nextMax = dto.salaryMax !== undefined ? dto.salaryMax : existing.salaryMax;
    if (nextMin !== null && nextMax !== null && nextMin > nextMax) {
      throw new BadRequestException('Minimum salary cannot exceed maximum salary');
    }

    if (dto.jobSourceId) {
      const source = await this.prisma.jobSource.findFirst({
        where: { id: dto.jobSourceId, userId },
        select: { id: true },
      });
      if (!source) {
        throw new NotFoundException('Selected job source not found');
      }
    }

    const uniqueTagIds = dto.tagIds ? [...new Set(dto.tagIds)] : undefined;
    if (uniqueTagIds && uniqueTagIds.length > 0) {
      const ownedCount = await this.prisma.tag.count({
        where: { id: { in: uniqueTagIds }, userId },
      });
      if (ownedCount !== uniqueTagIds.length) {
        throw new NotFoundException('One or more selected tags were not found');
      }
    }

    // NOTE: Ordinary updates modify updatedAt automatically via @updatedAt and NEVER mutate statusChangedAt.
    const updated = await this.prisma.$transaction(async (tx) => {
      let companyIdUpdate: string | undefined;
      if (dto.companyName?.trim()) {
        const company = await this.companiesService.findOrCreateByName(tx, userId, {
          name: dto.companyName,
          website: dto.companyWebsite,
          location: dto.companyLocation ?? dto.location,
        });
        companyIdUpdate = company.id;
      }

      if (uniqueTagIds !== undefined) {
        await tx.applicationTag.deleteMany({ where: { applicationId: id } });
      }

      return tx.application.update({
        where: { id },
        data: {
          ...(companyIdUpdate ? { companyId: companyIdUpdate } : {}),
          ...(typeof dto.jobTitle === 'string' && dto.jobTitle.trim()
            ? { jobTitle: dto.jobTitle.trim() }
            : {}),
          ...(dto.jobUrl !== undefined
            ? {
                jobUrl: typeof dto.jobUrl === 'string' ? dto.jobUrl.trim() || null : null,
                canonicalJobUrl: canonicalizeJobUrl(dto.jobUrl),
              }
            : {}),
          ...(dto.location !== undefined
            ? { location: typeof dto.location === 'string' ? dto.location.trim() || null : null }
            : {}),
          ...(dto.workMode !== undefined
            ? { workMode: dto.workMode as unknown as PrismaWorkMode }
            : {}),
          ...(dto.employmentType !== undefined
            ? { employmentType: dto.employmentType as unknown as PrismaEmploymentType }
            : {}),
          ...(dto.salaryMin !== undefined ? { salaryMin: dto.salaryMin } : {}),
          ...(dto.salaryMax !== undefined ? { salaryMax: dto.salaryMax } : {}),
          ...(dto.salaryCurrency !== undefined
            ? {
                salaryCurrency:
                  typeof dto.salaryCurrency === 'string'
                    ? dto.salaryCurrency.trim().toUpperCase() || null
                    : null,
              }
            : {}),
          ...(dto.experienceLevel !== undefined
            ? {
                experienceLevel:
                  typeof dto.experienceLevel === 'string'
                    ? dto.experienceLevel.trim() || null
                    : null,
              }
            : {}),
          ...(dto.jobDescription !== undefined
            ? {
                jobDescription:
                  typeof dto.jobDescription === 'string' ? dto.jobDescription.trim() || null : null,
              }
            : {}),
          ...(dto.jobSourceId !== undefined ? { jobSourceId: dto.jobSourceId || null } : {}),
          ...(dto.appliedAt !== undefined
            ? { appliedAt: dto.appliedAt ? new Date(dto.appliedAt) : null }
            : {}),
          ...(dto.priority !== undefined
            ? { priority: dto.priority as unknown as PrismaPriority }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(uniqueTagIds && uniqueTagIds.length > 0
            ? { tags: { create: uniqueTagIds.map((tagId) => ({ tagId })) } }
            : {}),
        },
        include: APPLICATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.APPLICATION_UPDATED,
      entityType: 'Application',
      entityId: id,
    });

    return mapApplicationDetail(updated);
  }

  async updateStatus(
    userId: string,
    id: string,
    dto: UpdateApplicationStatusDto,
  ): Promise<ApplicationDetail> {
    const existing = await this.prisma.application.findFirst({
      where: { id, userId },
      select: { id: true, currentStatusId: true, appliedAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Application not found');
    }

    const nextStatus = await this.statusesService.resolveAccessibleStatus(userId, dto.statusId);
    const now = new Date();

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextAppliedAt =
        dto.appliedAt !== undefined
          ? new Date(dto.appliedAt)
          : !existing.appliedAt && nextStatus.slug === 'applied'
            ? now
            : undefined;

      const app = await tx.application.update({
        where: { id },
        data: {
          currentStatusId: nextStatus.id,
          statusChangedAt: now,
          ...(nextAppliedAt !== undefined ? { appliedAt: nextAppliedAt } : {}),
        },
        include: APPLICATION_DETAIL_INCLUDE,
      });

      await tx.applicationStatusHistory.create({
        data: {
          applicationId: id,
          previousStatusId: existing.currentStatusId,
          newStatusId: nextStatus.id,
          changedByUserId: userId,
          notes: dto.notes?.trim() || null,
          changedAt: now,
        },
      });

      return tx.application.findUniqueOrThrow({
        where: { id: app.id },
        include: APPLICATION_DETAIL_INCLUDE,
      });
    });

    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.APPLICATION_STATUS_CHANGED,
      entityType: 'Application',
      entityId: id,
      metadata: {
        previousStatusId: existing.currentStatusId,
        newStatusId: nextStatus.id,
      },
    });

    return mapApplicationDetail(updated);
  }

  async archive(userId: string, id: string): Promise<ApplicationDetail> {
    return this.transitionLifecycle(
      userId,
      id,
      { archivedAt: new Date(), deletedAt: null },
      AuditAction.APPLICATION_ARCHIVED,
    );
  }

  async restore(userId: string, id: string): Promise<ApplicationDetail> {
    return this.transitionLifecycle(
      userId,
      id,
      { archivedAt: null, deletedAt: null },
      AuditAction.APPLICATION_RESTORED,
    );
  }

  async trash(userId: string, id: string): Promise<ApplicationDetail> {
    return this.transitionLifecycle(
      userId,
      id,
      { deletedAt: new Date() },
      AuditAction.APPLICATION_TRASHED,
    );
  }

  async remove(userId: string, id: string): Promise<{ success: boolean }> {
    const existing = await this.prisma.application.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Application not found');
    }

    await this.prisma.application.delete({ where: { id } });
    await this.auditService.log({
      actorUserId: userId,
      action: AuditAction.APPLICATION_DELETED,
      entityType: 'Application',
      entityId: id,
    });
    return { success: true };
  }

  async listSavedViews(userId: string): Promise<SavedApplicationView[]> {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { dashboardPreferences: true },
    });
    const prefs = (pref?.dashboardPreferences as Record<string, unknown> | null) ?? {};
    return Array.isArray(prefs.savedViews) ? (prefs.savedViews as SavedApplicationView[]) : [];
  }

  async saveView(userId: string, dto: CreateSavedViewDto): Promise<SavedApplicationView[]> {
    const current = await this.listSavedViews(userId);
    if (current.length >= 50) {
      throw new BadRequestException('Maximum of 50 saved views reached');
    }
    const cleanFilters: Record<string, string> = {};
    for (const [k, v] of Object.entries(dto.filters ?? {})) {
      if (typeof v === 'string' && v.trim().length > 0) {
        cleanFilters[k] = v.trim();
      }
    }
    const nextView: SavedApplicationView = {
      id: randomUUID(),
      name: dto.name.trim(),
      filters: cleanFilters,
    };
    const updatedViews = [...current, nextView];
    await this.persistSavedViews(userId, updatedViews);
    return updatedViews;
  }

  async deleteSavedView(userId: string, viewId: string): Promise<SavedApplicationView[]> {
    const current = await this.listSavedViews(userId);
    const updatedViews = current.filter((v) => v.id !== viewId);
    await this.persistSavedViews(userId, updatedViews);
    return updatedViews;
  }

  private async persistSavedViews(userId: string, views: SavedApplicationView[]): Promise<void> {
    const pref = await this.prisma.userPreference.findUnique({
      where: { userId },
      select: { dashboardPreferences: true },
    });
    const existingObj = (pref?.dashboardPreferences as Record<string, unknown> | null) ?? {};
    await this.prisma.userPreference.upsert({
      where: { userId },
      update: {
        dashboardPreferences: {
          ...existingObj,
          savedViews: views,
        } as unknown as Prisma.InputJsonValue,
      },
      create: {
        userId,
        dashboardPreferences: { savedViews: views } as unknown as Prisma.InputJsonValue,
      },
    });
  }

  private async transitionLifecycle(
    userId: string,
    id: string,
    data: { archivedAt?: Date | null; deletedAt?: Date | null },
    auditAction: AuditAction,
  ): Promise<ApplicationDetail> {
    const existing = await this.prisma.application.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Application not found');
    }

    const updated = await this.prisma.application.update({
      where: { id },
      data,
      include: APPLICATION_DETAIL_INCLUDE,
    });

    await this.auditService.log({
      actorUserId: userId,
      action: auditAction,
      entityType: 'Application',
      entityId: id,
    });

    return mapApplicationDetail(updated);
  }
}
