import { StatusCategory } from '@jobtrack/shared';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../../database/prisma.service';
import { AnalyticsAggregationService, resolveDateRangeUtc } from './analytics-aggregation.service';

describe('AnalyticsAggregationService', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
    userPreference: { findUnique: jest.fn() },
    application: { findMany: jest.fn() },
    reminder: { count: jest.fn() },
  } as unknown as PrismaService;

  let service: AnalyticsAggregationService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [AnalyticsAggregationService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(AnalyticsAggregationService);
  });

  it('resolves Asia/Kolkata midnight boundary accurately in UTC', () => {
    const ref = new Date('2026-12-18T10:00:00.000Z');
    const range = resolveDateRangeUtc('today', undefined, undefined, 'Asia/Kolkata', ref);
    // 2026-12-18 00:00:00 IST === 2026-12-17 18:30:00.000Z
    expect(range.gte?.toISOString()).toBe('2026-12-17T18:30:00.000Z');
    // 2026-12-18 23:59:59.999 IST === 2026-12-18 18:29:59.999Z
    expect(range.lte?.toISOString()).toBe('2026-12-18T18:29:59.999Z');
  });

  it('excludes SAVED and WITHDRAWN applications from submitted conversion denominator', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ timezone: 'Asia/Kolkata' });
    (prisma.userPreference.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.reminder.count as jest.Mock).mockResolvedValue(2);

    const appliedAt1 = new Date('2026-12-01T10:00:00.000Z');
    const interviewAt1 = new Date('2026-12-05T10:00:00.000Z');
    const appliedAt2 = new Date('2026-12-02T10:00:00.000Z');

    const apps = [
      // Saved draft (excluded from conversion denominator)
      {
        id: 'a-saved',
        jobTitle: 'Saved Role',
        location: 'Remote',
        appliedAt: null,
        archivedAt: null,
        statusChangedAt: new Date('2026-12-10T00:00:00.000Z'),
        createdAt: new Date('2026-12-10T00:00:00.000Z'),
        company: { id: 'c1', name: 'SavedCo' },
        jobSource: { id: 's1', name: 'LinkedIn' },
        currentStatus: {
          id: 'st-saved',
          name: 'Interested / Saved',
          slug: 'interested-saved',
          category: StatusCategory.SAVED,
          color: '#64748b',
          isTerminal: false,
        },
        statusHistory: [],
        interviews: [],
      },
      // Withdrawn (excluded from conversion denominator)
      {
        id: 'a-withdrawn',
        jobTitle: 'Withdrawn Role',
        location: 'Bengaluru',
        appliedAt: appliedAt2,
        archivedAt: null,
        statusChangedAt: new Date('2026-12-05T00:00:00.000Z'),
        createdAt: appliedAt2,
        company: { id: 'c2', name: 'WithCo' },
        jobSource: { id: 's1', name: 'LinkedIn' },
        currentStatus: {
          id: 'st-withdrawn',
          name: 'Withdrawn',
          slug: 'withdrawn',
          category: StatusCategory.WITHDRAWN,
          color: '#64748b',
          isTerminal: true,
        },
        statusHistory: [],
        interviews: [],
      },
      // Submitted -> Interview -> Offer
      {
        id: 'a-offer',
        jobTitle: 'Senior Engineer',
        location: 'Remote',
        appliedAt: appliedAt1,
        archivedAt: null,
        statusChangedAt: new Date('2026-12-09T10:00:00.000Z'),
        createdAt: appliedAt1,
        company: { id: 'c3', name: 'Acme' },
        jobSource: { id: 's2', name: 'Referral' },
        currentStatus: {
          id: 'st-offer',
          name: 'Offer Received',
          slug: 'offer-received',
          category: StatusCategory.OFFER,
          color: '#10b981',
          isTerminal: false,
        },
        statusHistory: [
          {
            changedAt: appliedAt1,
            newStatus: {
              id: 'st-app',
              name: 'Applied',
              slug: 'applied',
              category: StatusCategory.IN_PROGRESS,
              color: '#2563eb',
            },
          },
          {
            changedAt: new Date('2026-12-03T10:00:00.000Z'),
            newStatus: {
              id: 'st-scr',
              name: 'Screening',
              slug: 'screening',
              category: StatusCategory.IN_PROGRESS,
              color: '#0ea5e9',
            },
          },
          {
            changedAt: new Date('2026-12-09T10:00:00.000Z'),
            newStatus: {
              id: 'st-offer',
              name: 'Offer Received',
              slug: 'offer-received',
              category: StatusCategory.OFFER,
              color: '#10b981',
            },
          },
        ],
        interviews: [{ id: 'iv-1', scheduledAt: interviewAt1, outcome: 'PASSED' }],
      },
      // Submitted -> still Applied
      {
        id: 'a-applied',
        jobTitle: 'Platform Dev',
        location: 'Hybrid',
        appliedAt: appliedAt2,
        archivedAt: null,
        statusChangedAt: appliedAt2,
        createdAt: appliedAt2,
        company: { id: 'c4', name: 'Beta' },
        jobSource: { id: 's1', name: 'LinkedIn' },
        currentStatus: {
          id: 'st-app',
          name: 'Applied',
          slug: 'applied',
          category: StatusCategory.IN_PROGRESS,
          color: '#2563eb',
          isTerminal: false,
        },
        statusHistory: [
          {
            changedAt: appliedAt2,
            newStatus: {
              id: 'st-app',
              name: 'Applied',
              slug: 'applied',
              category: StatusCategory.IN_PROGRESS,
              color: '#2563eb',
            },
          },
        ],
        interviews: [],
      },
    ];

    (prisma.application.findMany as jest.Mock)
      .mockResolvedValueOnce(apps)
      .mockResolvedValueOnce([{ appliedAt: appliedAt1 }, { appliedAt: appliedAt2 }]);

    const overview = await service.getDashboardOverview('user-1', {});

    expect(prisma.application.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'user-1', deletedAt: null }),
      }),
    );
    expect(overview.summary.totalApplications).toBe(4);
    expect(overview.summary.jobsSaved).toBe(1);
    expect(overview.summary.jobsApplied).toBe(3);
    // Only 2 submitted applications (SAVED and WITHDRAWN excluded!)
    expect(overview.conversions.submittedDenominator).toBe(2);
    expect(overview.conversions.responsesReceived).toBe(1);
    expect(overview.conversions.interviewsObtained).toBe(1);
    expect(overview.conversions.offersReceived).toBe(1);
    expect(overview.conversions.interviewConversionRatePct).toBe(50);
    expect(overview.conversions.offerConversionRatePct).toBe(50);
    expect(overview.timing.avgTimeToFirstResponseDays).toBe(2);
    expect(overview.timing.avgTimeToInterviewDays).toBe(4);
    expect(overview.timing.avgTimeToOfferDays).toBe(8);
  });
});
