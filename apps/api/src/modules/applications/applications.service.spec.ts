import { Priority, StatusCategory } from '@jobtrack/shared';
import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { ApplicationStatusesService } from '../application-statuses/application-statuses.service';
import type { AuditService } from '../audit/audit.service';
import type { CompaniesService } from '../companies/companies.service';
import type { JobSourcesService } from '../job-sources/job-sources.service';
import { ApplicationsService, canonicalizeJobUrl } from './applications.service';
import type { UrlExtractorService } from './url-extractor.service';

describe('ApplicationsService', () => {
  const baseStatus = {
    id: 'status-applied',
    userId: null,
    name: 'Applied',
    slug: 'applied',
    category: StatusCategory.IN_PROGRESS,
    color: '#2563eb',
    sortOrder: 2,
    isSystem: true,
    isTerminal: false,
    isActive: true,
  };

  const makeDetailRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'app-1',
    userId: 'user-1',
    companyId: 'comp-1',
    company: { id: 'comp-1', name: 'Acme', website: null, logoUrl: null, location: null },
    jobTitle: 'Backend Engineer',
    jobUrl: 'https://acme.test/jobs/1',
    canonicalJobUrl: 'https://acme.test/jobs/1',
    location: 'Remote',
    workMode: 'REMOTE',
    employmentType: 'FULL_TIME',
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    experienceLevel: null,
    jobDescription: null,
    jobSourceId: null,
    jobSource: null,
    currentStatusId: 'status-applied',
    currentStatus: baseStatus,
    appliedAt: new Date('2026-12-01T00:00:00Z'),
    priority: Priority.MEDIUM,
    notes: 'Initial note',
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    statusChangedAt: new Date('2026-12-01T00:00:00Z'),
    archivedAt: null,
    deletedAt: null,
    tags: [],
    reminders: [],
    statusHistory: [
      {
        id: 'hist-1',
        applicationId: 'app-1',
        previousStatusId: null,
        previousStatus: null,
        newStatusId: 'status-applied',
        newStatus: baseStatus,
        changedByUserId: 'user-1',
        notes: 'Initial application status recorded',
        changedAt: new Date('2026-12-01T00:00:00Z'),
        createdAt: new Date('2026-12-01T00:00:00Z'),
      },
    ],
    ...overrides,
  });

  it('canonicalizes tracking params in job URLs', () => {
    expect(canonicalizeJobUrl('https://Careers.Acme.com/jobs/123/?utm_source=linkedin#top')).toBe(
      'https://careers.acme.com/jobs/123',
    );
  });

  it('enforces ownership on getById and updates notes without touching statusChangedAt', async () => {
    const txUpdate = jest.fn().mockResolvedValue(makeDetailRow({ notes: 'Edited note' }));
    const prisma = {
      application: {
        findFirst: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          application: { update: txUpdate },
        }),
      ),
    } as unknown as PrismaService;

    const service = new ApplicationsService(
      prisma,
      {} as CompaniesService,
      {} as JobSourcesService,
      {} as ApplicationStatusesService,
      {} as UrlExtractorService,
      { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    );

    (prisma.application.findFirst as jest.Mock).mockResolvedValueOnce(null);
    await expect(service.getById('other-user', 'app-1')).rejects.toThrow(NotFoundException);

    (prisma.application.findFirst as jest.Mock).mockResolvedValueOnce({
      id: 'app-1',
      salaryMin: null,
      salaryMax: null,
    });
    await service.update('user-1', 'app-1', { notes: 'Edited note' });

    const updatePayload = txUpdate.mock.calls[0]?.[0]?.data as Record<string, unknown>;
    expect(updatePayload.notes).toBe('Edited note');
    expect(updatePayload.statusChangedAt).toBeUndefined();
  });

  it('records permanent status history inside transaction on status change', async () => {
    const interviewStatus = {
      ...baseStatus,
      id: 'status-int',
      name: 'Interview',
      slug: 'interview',
    };
    const appUpdate = jest.fn().mockResolvedValue({ id: 'app-1' });
    const historyCreate = jest.fn().mockResolvedValue({ id: 'hist-2' });
    const findUniqueOrThrow = jest
      .fn()
      .mockResolvedValue(
        makeDetailRow({ currentStatusId: 'status-int', currentStatus: interviewStatus }),
      );

    const prisma = {
      application: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'app-1',
          currentStatusId: 'status-applied',
          appliedAt: new Date('2026-12-01T00:00:00Z'),
        }),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({
          application: { update: appUpdate, findUniqueOrThrow },
          applicationStatusHistory: { create: historyCreate },
        }),
      ),
    } as unknown as PrismaService;

    const statusesService = {
      resolveAccessibleStatus: jest.fn().mockResolvedValue(interviewStatus),
    } as unknown as ApplicationStatusesService;

    const service = new ApplicationsService(
      prisma,
      {} as CompaniesService,
      {} as JobSourcesService,
      statusesService,
      {} as UrlExtractorService,
      { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService,
    );

    await service.updateStatus('user-1', 'app-1', {
      statusId: 'status-int',
      notes: 'Phone screen scheduled',
    });

    expect(appUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          currentStatusId: 'status-int',
          statusChangedAt: expect.any(Date),
        }),
      }),
    );
    expect(historyCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        applicationId: 'app-1',
        previousStatusId: 'status-applied',
        newStatusId: 'status-int',
        changedByUserId: 'user-1',
        notes: 'Phone screen scheduled',
      }),
    });
  });
});
