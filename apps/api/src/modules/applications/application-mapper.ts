import type {
  ApplicationDetail,
  ApplicationListItem,
  EmploymentType,
  Priority,
  StatusCategory,
  WorkMode,
} from '@jobtrack/shared';
import type { Prisma } from '@prisma/client';

export const APPLICATION_LIST_INCLUDE = {
  company: {
    select: { id: true, name: true, website: true, logoUrl: true, location: true },
  },
  jobSource: {
    select: { id: true, name: true, isDefault: true },
  },
  currentStatus: true,
  tags: {
    include: {
      tag: { select: { id: true, name: true, color: true } },
    },
  },
  reminders: {
    where: { status: 'PENDING' as const },
    orderBy: { dueAt: 'asc' as const },
    take: 1,
    select: { dueAt: true },
  },
} satisfies Prisma.ApplicationInclude;

export type ApplicationListRow = Prisma.ApplicationGetPayload<{
  include: typeof APPLICATION_LIST_INCLUDE;
}>;

export function mapApplicationListItem(row: ApplicationListRow): ApplicationListItem {
  return {
    id: row.id,
    company: row.company,
    jobTitle: row.jobTitle,
    jobUrl: row.jobUrl,
    canonicalJobUrl: row.canonicalJobUrl,
    location: row.location,
    workMode: row.workMode as unknown as WorkMode | null,
    employmentType: row.employmentType as unknown as EmploymentType | null,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    salaryCurrency: row.salaryCurrency,
    experienceLevel: row.experienceLevel,
    jobSource: row.jobSource,
    currentStatus: {
      ...row.currentStatus,
      category: row.currentStatus.category as unknown as StatusCategory,
    },
    appliedAt: row.appliedAt ? row.appliedAt.toISOString() : null,
    priority: row.priority as unknown as Priority,
    tags: row.tags.map((t) => t.tag),
    nextFollowUpAt: row.reminders[0]?.dueAt ? row.reminders[0].dueAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    statusChangedAt: row.statusChangedAt.toISOString(),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
  };
}

export const APPLICATION_DETAIL_INCLUDE = {
  ...APPLICATION_LIST_INCLUDE,
  statusHistory: {
    include: {
      previousStatus: true,
      newStatus: true,
    },
    orderBy: [{ changedAt: 'asc' as const }, { createdAt: 'asc' as const }],
  },
} satisfies Prisma.ApplicationInclude;

export type ApplicationDetailRow = Prisma.ApplicationGetPayload<{
  include: typeof APPLICATION_DETAIL_INCLUDE;
}>;

export function mapApplicationDetail(row: ApplicationDetailRow): ApplicationDetail {
  return {
    ...mapApplicationListItem(row),
    jobDescription: row.jobDescription,
    notes: row.notes,
    statusHistory: row.statusHistory.map((h) => ({
      id: h.id,
      applicationId: h.applicationId,
      previousStatus: h.previousStatus
        ? {
            ...h.previousStatus,
            category: h.previousStatus.category as unknown as StatusCategory,
          }
        : null,
      newStatus: {
        ...h.newStatus,
        category: h.newStatus.category as unknown as StatusCategory,
      },
      changedByUserId: h.changedByUserId,
      notes: h.notes,
      changedAt: h.changedAt.toISOString(),
      createdAt: h.createdAt.toISOString(),
    })),
  };
}
