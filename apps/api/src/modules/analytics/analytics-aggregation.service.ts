import {
  type AnalyticsOverviewResponse,
  type ConversionRates,
  type DashboardDatePreset,
  type DashboardFunnelResponse,
  type DashboardOverviewResponse,
  type DashboardSummaryCards,
  type DashboardTrendsResponse,
  DEFAULT_TIMEZONE,
  type DistributionItem,
  type FollowUpAttentionItem,
  type GoalProgress,
  InterviewOutcome,
  ReminderStatus,
  type SourcePerformanceItem,
  StatusCategory,
  type StatusDurationItem,
  type TimeMetrics,
  type TrendPoint,
} from '@jobtrack/shared';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { AnalyticsFilterDto } from './dto/analytics-filter.dto';

const FORMULA_DEFINITIONS = {
  denominator:
    'Submitted applications with appliedAt present, excluding SAVED drafts and WITHDRAWN applications.',
  responseRate:
    'Responses Received (applications moving past Applied into Screening/Assessment/Interview/Offer/Rejection) / Submitted Denominator * 100.',
  interviewConversionRate:
    'Interviews Obtained (submitted apps with >=1 Interview or reaching INTERVIEW/OFFER status) / Submitted Denominator * 100.',
  offerConversionRate:
    'Offers Received (submitted apps reaching Offer status) / Submitted Denominator * 100.',
  rejectionRate:
    'Rejections Received (submitted apps currently in REJECTED category) / Submitted Denominator * 100.',
} as const;

const INITIAL_PENDING_SLUGS = new Set([
  'interested-saved',
  'applied',
  'application-viewed',
  'no-response-ghosted',
]);

function isResponseStatus(status: { slug: string; category: string }): boolean {
  const cat = status.category as StatusCategory;
  return (
    cat === StatusCategory.INTERVIEW ||
    cat === StatusCategory.OFFER ||
    cat === StatusCategory.REJECTED ||
    (cat === StatusCategory.IN_PROGRESS && !INITIAL_PENDING_SLUGS.has(status.slug))
  );
}

interface DatasetApp {
  appliedAt: Date | null;
  currentStatus: { category: string };
  statusHistory: Array<{ changedAt: Date; newStatus: { category: string } }>;
  interviews: Array<unknown>;
}

function isSubmittedForConversions(app: Pick<DatasetApp, 'appliedAt' | 'currentStatus'>): boolean {
  const cat = app.currentStatus.category as StatusCategory;
  return app.appliedAt !== null && cat !== StatusCategory.SAVED && cat !== StatusCategory.WITHDRAWN;
}

function hasReachedInterviewStage(app: DatasetApp): boolean {
  const cat = app.currentStatus.category as StatusCategory;
  return (
    app.interviews.length > 0 ||
    cat === StatusCategory.INTERVIEW ||
    cat === StatusCategory.OFFER ||
    app.statusHistory.some(
      (h) =>
        h.newStatus.category === StatusCategory.INTERVIEW ||
        h.newStatus.category === StatusCategory.OFFER,
    )
  );
}

function hasReachedOfferStage(app: DatasetApp): boolean {
  const cat = app.currentStatus.category as StatusCategory;
  return (
    cat === StatusCategory.OFFER ||
    app.statusHistory.some((h) => h.newStatus.category === StatusCategory.OFFER)
  );
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return round1((numerator / denominator) * 100);
}

function avgOrNull(values: number[]): number | null {
  if (values.length === 0) return null;
  const total = values.reduce((acc, v) => acc + v, 0);
  return round1(total / values.length);
}

function getTimeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  const wallUtc = Date.UTC(
    map.year ?? date.getUTCFullYear(),
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0,
  );
  const truncatedMs = date.getTime() - (date.getTime() % 1000);
  return wallUtc - truncatedMs;
}

function getZonedYmd(date: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }
  return {
    year: map.year ?? date.getUTCFullYear(),
    month: map.month ?? 1,
    day: map.day ?? 1,
  };
}

function zonedBoundaryUtc(
  year: number,
  month: number,
  day: number,
  endOfDay: boolean,
  timeZone: string,
): Date {
  const wallUtcMs = Date.UTC(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  );
  const offset = getTimeZoneOffsetMs(new Date(wallUtcMs), timeZone);
  const refinedOffset = getTimeZoneOffsetMs(new Date(wallUtcMs - offset), timeZone);
  return new Date(wallUtcMs - refinedOffset);
}

export function resolveDateRangeUtc(
  preset: DashboardDatePreset | undefined,
  fromStr: string | undefined,
  toStr: string | undefined,
  timeZone: string,
  now = new Date(),
): { gte?: Date; lte?: Date } {
  if (!preset || preset === 'all') {
    if (!fromStr && !toStr) return {};
  }

  const today = getZonedYmd(now, timeZone);
  const endToday = zonedBoundaryUtc(today.year, today.month, today.day, true, timeZone);

  if (preset === 'today') {
    return {
      gte: zonedBoundaryUtc(today.year, today.month, today.day, false, timeZone),
      lte: endToday,
    };
  }

  if (preset === '7d' || preset === '30d' || preset === '90d') {
    const days = preset === '7d' ? 6 : preset === '30d' ? 29 : 89;
    const startCal = new Date(Date.UTC(today.year, today.month - 1, today.day - days));
    return {
      gte: zonedBoundaryUtc(
        startCal.getUTCFullYear(),
        startCal.getUTCMonth() + 1,
        startCal.getUTCDate(),
        false,
        timeZone,
      ),
      lte: endToday,
    };
  }

  if (preset === 'this_month') {
    return {
      gte: zonedBoundaryUtc(today.year, today.month, 1, false, timeZone),
      lte: endToday,
    };
  }

  if (preset === 'previous_month') {
    const prevMonthEnd = new Date(Date.UTC(today.year, today.month - 1, 0));
    return {
      gte: zonedBoundaryUtc(
        prevMonthEnd.getUTCFullYear(),
        prevMonthEnd.getUTCMonth() + 1,
        1,
        false,
        timeZone,
      ),
      lte: zonedBoundaryUtc(
        prevMonthEnd.getUTCFullYear(),
        prevMonthEnd.getUTCMonth() + 1,
        prevMonthEnd.getUTCDate(),
        true,
        timeZone,
      ),
    };
  }

  const range: { gte?: Date; lte?: Date } = {};
  if (fromStr) {
    const parsedFrom = fromStr.slice(0, 10).split('-').map(Number);
    if (parsedFrom.length === 3 && parsedFrom.every((n) => Number.isFinite(n))) {
      range.gte = zonedBoundaryUtc(parsedFrom[0]!, parsedFrom[1]!, parsedFrom[2]!, false, timeZone);
    }
  }
  if (toStr) {
    const parsedTo = toStr.slice(0, 10).split('-').map(Number);
    if (parsedTo.length === 3 && parsedTo.every((n) => Number.isFinite(n))) {
      range.lte = zonedBoundaryUtc(parsedTo[0]!, parsedTo[1]!, parsedTo[2]!, true, timeZone);
    }
  }
  return range;
}

@Injectable()
export class AnalyticsAggregationService {
  constructor(private readonly prisma: PrismaService) {}

  private async getUserContext(userId: string) {
    const [user, pref] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } }),
      this.prisma.userPreference.findUnique({
        where: { userId },
        select: { timezone: true, notificationPreferences: true, dashboardPreferences: true },
      }),
    ]);

    const timezone = pref?.timezone || user?.timezone || DEFAULT_TIMEZONE;
    const rawNotif = (pref?.notificationPreferences ?? {}) as Record<string, unknown>;
    const noResponseDays =
      typeof rawNotif.noResponseDays === 'number' && rawNotif.noResponseDays > 0
        ? rawNotif.noResponseDays
        : 14;
    const rawDash = (pref?.dashboardPreferences ?? {}) as Record<string, unknown>;
    const weeklyTarget =
      typeof rawDash.weeklyGoal === 'number' && rawDash.weeklyGoal > 0 ? rawDash.weeklyGoal : 10;
    const monthlyTarget =
      typeof rawDash.monthlyGoal === 'number' && rawDash.monthlyGoal > 0 ? rawDash.monthlyGoal : 40;

    return { timezone, noResponseDays, weeklyTarget, monthlyTarget };
  }

  private async loadDataset(userId: string, filter: AnalyticsFilterDto) {
    const ctx = await this.getUserContext(userId);
    const dateRange = resolveDateRangeUtc(filter.preset, filter.from, filter.to, ctx.timezone);

    const where: Prisma.ApplicationWhereInput = {
      userId,
      deletedAt: null,
      ...(filter.statusId ? { currentStatusId: filter.statusId } : {}),
      ...(filter.jobSourceId ? { jobSourceId: filter.jobSourceId } : {}),
      ...(filter.workMode ? { workMode: filter.workMode } : {}),
      ...(filter.location
        ? { location: { contains: filter.location.trim(), mode: 'insensitive' } }
        : {}),
      ...(dateRange.gte || dateRange.lte
        ? {
            OR: [
              {
                appliedAt: {
                  ...(dateRange.gte ? { gte: dateRange.gte } : {}),
                  ...(dateRange.lte ? { lte: dateRange.lte } : {}),
                },
              },
              {
                appliedAt: null,
                createdAt: {
                  ...(dateRange.gte ? { gte: dateRange.gte } : {}),
                  ...(dateRange.lte ? { lte: dateRange.lte } : {}),
                },
              },
            ],
          }
        : {}),
    };

    const goalNow = new Date();
    const goalSevenDayStart = resolveDateRangeUtc(
      '7d',
      undefined,
      undefined,
      ctx.timezone,
      goalNow,
    ).gte;
    const goalMonthStart = resolveDateRangeUtc(
      'this_month',
      undefined,
      undefined,
      ctx.timezone,
      goalNow,
    ).gte;
    const goalWindowStart =
      goalSevenDayStart && goalMonthStart
        ? goalSevenDayStart < goalMonthStart
          ? goalSevenDayStart
          : goalMonthStart
        : (goalSevenDayStart ?? goalMonthStart);

    const [applications, followUpsDue, allSubmittedForGoals] = await Promise.all([
      this.prisma.application.findMany({
        where,
        select: {
          id: true,
          jobTitle: true,
          location: true,
          appliedAt: true,
          archivedAt: true,
          statusChangedAt: true,
          createdAt: true,
          company: { select: { id: true, name: true } },
          jobSource: { select: { id: true, name: true } },
          currentStatus: {
            select: {
              id: true,
              name: true,
              slug: true,
              category: true,
              color: true,
              isTerminal: true,
            },
          },
          statusHistory: {
            orderBy: { changedAt: 'asc' },
            select: {
              changedAt: true,
              newStatus: {
                select: { id: true, name: true, slug: true, category: true, color: true },
              },
            },
          },
          interviews: {
            select: { id: true, scheduledAt: true, outcome: true },
            orderBy: { scheduledAt: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.reminder.count({
        where: {
          userId,
          status: { in: [ReminderStatus.PENDING, ReminderStatus.SNOOZED] },
          dueAt: { lte: goalNow },
          application: { deletedAt: null },
        },
      }),
      this.prisma.application.findMany({
        where: {
          userId,
          deletedAt: null,
          appliedAt: { gte: goalWindowStart },
          currentStatus: {
            category: { notIn: [StatusCategory.SAVED, StatusCategory.WITHDRAWN] },
          },
        },
        select: { appliedAt: true },
      }),
    ]);

    return { ctx, applications, followUpsDue, allSubmittedForGoals };
  }

  private computeMetrics(dataset: Awaited<ReturnType<AnalyticsAggregationService['loadDataset']>>) {
    const now = new Date();
    const nowMs = now.getTime();
    const { ctx, applications, followUpsDue, allSubmittedForGoals } = dataset;

    const statusCounts = new Map<string, DistributionItem>();
    const companyCounts = new Map<string, number>();
    const locationCounts = new Map<string, number>();
    const interviewOutcomes = new Map<string, number>();

    let jobsSaved = 0;
    let jobsApplied = 0;
    let applicationsInProgress = 0;
    let interviewsScheduled = 0;
    let upcomingInterviews = 0;
    let offersReceivedCount = 0;
    let rejectedApplications = 0;
    let pendingResponses = 0;
    let applicationsWithNoResponse = 0;
    let archivedApplications = 0;

    let submittedDenominator = 0;
    let excludedSavedAndWithdrawn = 0;
    let responsesReceived = 0;
    let interviewsObtained = 0;
    let offersObtained = 0;
    let rejectionsObtained = 0;

    const firstResponseDays: number[] = [];
    const timeToInterviewDays: number[] = [];
    const timeToOfferDays: number[] = [];
    const followUpAttention: FollowUpAttentionItem[] = [];

    for (const app of applications) {
      if (app.archivedAt) archivedApplications += 1;

      const status = app.currentStatus;
      const existingStatus = statusCounts.get(status.id);
      if (existingStatus) {
        existingStatus.count += 1;
      } else {
        statusCounts.set(status.id, {
          key: status.id,
          label: status.name,
          count: 1,
          color: status.color,
        });
      }

      companyCounts.set(app.company.name, (companyCounts.get(app.company.name) ?? 0) + 1);
      const locLabel = app.location?.trim() || 'Unspecified';
      locationCounts.set(locLabel, (locationCounts.get(locLabel) ?? 0) + 1);

      const cat = status.category as StatusCategory;
      if (cat === StatusCategory.SAVED) jobsSaved += 1;
      if (app.appliedAt !== null) jobsApplied += 1;
      if (cat === StatusCategory.IN_PROGRESS || cat === StatusCategory.INTERVIEW) {
        applicationsInProgress += 1;
      }
      if (cat === StatusCategory.OFFER && status.slug !== 'offer-declined') {
        offersReceivedCount += 1;
      }
      if (cat === StatusCategory.REJECTED) rejectedApplications += 1;

      const daysSinceChange = Math.floor(
        Math.max(0, nowMs - app.statusChangedAt.getTime()) / 86_400_000,
      );
      if (status.slug === 'applied' || status.slug === 'application-viewed') {
        pendingResponses += 1;
        if (daysSinceChange >= ctx.noResponseDays) {
          applicationsWithNoResponse += 1;
        }
        if (daysSinceChange >= 5 && !app.archivedAt) {
          followUpAttention.push({
            id: app.id,
            companyName: app.company.name,
            jobTitle: app.jobTitle,
            statusName: status.name,
            appliedAt: app.appliedAt ? app.appliedAt.toISOString() : null,
            daysSinceStatusChange: daysSinceChange,
          });
        }
      } else if (status.slug === 'no-response-ghosted') {
        applicationsWithNoResponse += 1;
      }

      for (const iv of app.interviews) {
        interviewsScheduled += 1;
        interviewOutcomes.set(iv.outcome, (interviewOutcomes.get(iv.outcome) ?? 0) + 1);
        if (
          (iv.outcome === InterviewOutcome.UPCOMING || iv.outcome === InterviewOutcome.PENDING) &&
          iv.scheduledAt.getTime() >= nowMs
        ) {
          upcomingInterviews += 1;
        }
      }

      if (!isSubmittedForConversions(app) || app.appliedAt === null) {
        excludedSavedAndWithdrawn += 1;
        continue;
      }

      submittedDenominator += 1;
      const appliedMs = app.appliedAt.getTime();

      const firstResponseEvent = app.statusHistory.find(
        (h) => isResponseStatus(h.newStatus) && h.changedAt.getTime() >= appliedMs,
      );
      const hasSubstantiveResponse =
        Boolean(firstResponseEvent) || isResponseStatus(status) || app.interviews.length > 0;
      if (hasSubstantiveResponse) {
        responsesReceived += 1;
        if (firstResponseEvent) {
          firstResponseDays.push((firstResponseEvent.changedAt.getTime() - appliedMs) / 86_400_000);
        }
      }

      const firstInterviewEvent = app.statusHistory.find(
        (h) =>
          (h.newStatus.category === StatusCategory.INTERVIEW ||
            h.newStatus.category === StatusCategory.OFFER) &&
          h.changedAt.getTime() >= appliedMs,
      );
      if (hasReachedInterviewStage(app)) {
        interviewsObtained += 1;
        const firstIvTs =
          app.interviews[0]?.scheduledAt.getTime() ?? firstInterviewEvent?.changedAt.getTime();
        if (firstIvTs !== undefined && firstIvTs >= appliedMs) {
          timeToInterviewDays.push((firstIvTs - appliedMs) / 86_400_000);
        }
      }

      const firstOfferEvent = app.statusHistory.find(
        (h) => h.newStatus.category === StatusCategory.OFFER && h.changedAt.getTime() >= appliedMs,
      );
      if (hasReachedOfferStage(app)) {
        offersObtained += 1;
        if (firstOfferEvent) {
          timeToOfferDays.push((firstOfferEvent.changedAt.getTime() - appliedMs) / 86_400_000);
        }
      }

      if (cat === StatusCategory.REJECTED) {
        rejectionsObtained += 1;
      }
    }

    const summary: DashboardSummaryCards = {
      totalApplications: applications.length,
      jobsSaved,
      jobsApplied,
      applicationsInProgress,
      interviewsScheduled,
      upcomingInterviews,
      offersReceived: offersReceivedCount,
      rejectedApplications,
      pendingResponses,
      followUpsDue,
      applicationsWithNoResponse,
      archivedApplications,
    };

    const conversions: ConversionRates = {
      submittedDenominator,
      responsesReceived,
      interviewsObtained,
      offersReceived: offersObtained,
      rejectionsReceived: rejectionsObtained,
      responseRatePct: pct(responsesReceived, submittedDenominator),
      interviewConversionRatePct: pct(interviewsObtained, submittedDenominator),
      offerConversionRatePct: pct(offersObtained, submittedDenominator),
      rejectionRatePct: pct(rejectionsObtained, submittedDenominator),
      formulaDefinitions: { ...FORMULA_DEFINITIONS },
    };

    const timing: TimeMetrics = {
      avgTimeToFirstResponseDays: avgOrNull(firstResponseDays),
      avgTimeToInterviewDays: avgOrNull(timeToInterviewDays),
      avgTimeToOfferDays: avgOrNull(timeToOfferDays),
    };

    const statusDistribution = [...statusCounts.values()];
    const companyDistribution: DistributionItem[] = [...companyCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ key: name, label: name, count }));
    const locationDistribution: DistributionItem[] = [...locationCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([loc, count]) => ({ key: loc, label: loc, count }));
    const interviewOutcomeDist: DistributionItem[] = [...interviewOutcomes.entries()].map(
      ([outcome, count]) => ({ key: outcome, label: outcome, count }),
    );

    const sevenDayStart = resolveDateRangeUtc('7d', undefined, undefined, ctx.timezone, now).gte;
    const monthStart = resolveDateRangeUtc(
      'this_month',
      undefined,
      undefined,
      ctx.timezone,
      now,
    ).gte;
    let weeklyApplied = 0;
    let monthlyApplied = 0;
    for (const item of allSubmittedForGoals) {
      if (!item.appliedAt) continue;
      if (sevenDayStart && item.appliedAt >= sevenDayStart) weeklyApplied += 1;
      if (monthStart && item.appliedAt >= monthStart) monthlyApplied += 1;
    }

    const goals: GoalProgress = {
      weeklyTarget: ctx.weeklyTarget,
      weeklyApplied,
      weeklyPct: Math.min(100, pct(weeklyApplied, ctx.weeklyTarget)),
      monthlyTarget: ctx.monthlyTarget,
      monthlyApplied,
      monthlyPct: Math.min(100, pct(monthlyApplied, ctx.monthlyTarget)),
    };

    return {
      timezone: ctx.timezone,
      summary,
      conversions,
      timing,
      statusDistribution,
      companyDistribution,
      locationDistribution,
      interviewOutcomeDist,
      followUpAttention: followUpAttention
        .sort((a, b) => b.daysSinceStatusChange - a.daysSinceStatusChange)
        .slice(0, 10),
      goals,
      excludedSavedAndWithdrawn,
    };
  }

  async getDashboardOverview(
    userId: string,
    filter: AnalyticsFilterDto = {},
  ): Promise<DashboardOverviewResponse> {
    const dataset = await this.loadDataset(userId, filter);
    const m = this.computeMetrics(dataset);
    return {
      timezone: m.timezone,
      summary: m.summary,
      conversions: m.conversions,
      timing: m.timing,
      statusDistribution: m.statusDistribution,
      companyDistribution: m.companyDistribution,
      locationDistribution: m.locationDistribution,
      followUpAttention: m.followUpAttention,
      goals: m.goals,
    };
  }

  private buildTrends(
    applications: Awaited<ReturnType<AnalyticsAggregationService['loadDataset']>>['applications'],
    tz: string,
  ): DashboardTrendsResponse {
    const weeklyMap = new Map<string, TrendPoint>();
    const monthlyMap = new Map<string, TrendPoint>();

    for (const app of applications) {
      if (!isSubmittedForConversions(app) || app.appliedAt === null) {
        continue;
      }
      const refDate = app.appliedAt;
      const { year, month, day } = getZonedYmd(refDate, tz);
      const utcDay = new Date(Date.UTC(year, month - 1, day));
      const dow = (utcDay.getUTCDay() + 6) % 7;
      const weekStart = new Date(Date.UTC(year, month - 1, day - dow));
      const weekKey = weekStart.toISOString().slice(0, 10);
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;

      const hasInterview = hasReachedInterviewStage(app);
      const hasOffer = hasReachedOfferStage(app);

      const w = weeklyMap.get(weekKey) ?? {
        bucket: weekKey,
        label: `Wk ${weekKey}`,
        applications: 0,
        interviews: 0,
        offers: 0,
      };
      w.applications += 1;
      if (hasInterview) w.interviews += 1;
      if (hasOffer) w.offers += 1;
      weeklyMap.set(weekKey, w);

      const m = monthlyMap.get(monthKey) ?? {
        bucket: monthKey,
        label: monthKey,
        applications: 0,
        interviews: 0,
        offers: 0,
      };
      m.applications += 1;
      if (hasInterview) m.interviews += 1;
      if (hasOffer) m.offers += 1;
      monthlyMap.set(monthKey, m);
    }

    return {
      weekly: [...weeklyMap.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)).slice(-12),
      monthly: [...monthlyMap.values()].sort((a, b) => a.bucket.localeCompare(b.bucket)).slice(-12),
    };
  }

  private buildFunnel(
    m: ReturnType<AnalyticsAggregationService['computeMetrics']>,
  ): DashboardFunnelResponse {
    const denom = m.conversions.submittedDenominator;
    return {
      denominator: denom,
      excludedSavedAndWithdrawn: m.excludedSavedAndWithdrawn,
      stages: [
        { stage: 'Submitted', count: denom, conversionFromSubmittedPct: denom > 0 ? 100 : 0 },
        {
          stage: 'Responded',
          count: m.conversions.responsesReceived,
          conversionFromSubmittedPct: m.conversions.responseRatePct,
        },
        {
          stage: 'Interviewed',
          count: m.conversions.interviewsObtained,
          conversionFromSubmittedPct: m.conversions.interviewConversionRatePct,
        },
        {
          stage: 'Offers',
          count: m.conversions.offersReceived,
          conversionFromSubmittedPct: m.conversions.offerConversionRatePct,
        },
      ],
    };
  }

  async getTrends(
    userId: string,
    filter: AnalyticsFilterDto = {},
  ): Promise<DashboardTrendsResponse> {
    const dataset = await this.loadDataset(userId, filter);
    return this.buildTrends(dataset.applications, dataset.ctx.timezone);
  }

  async getFunnel(
    userId: string,
    filter: AnalyticsFilterDto = {},
  ): Promise<DashboardFunnelResponse> {
    const dataset = await this.loadDataset(userId, filter);
    const m = this.computeMetrics(dataset);
    return this.buildFunnel(m);
  }

  async getAnalyticsOverview(
    userId: string,
    filter: AnalyticsFilterDto = {},
  ): Promise<AnalyticsOverviewResponse> {
    const dataset = await this.loadDataset(userId, filter);
    const m = this.computeMetrics(dataset);
    const trends = this.buildTrends(dataset.applications, dataset.ctx.timezone);
    const funnel = this.buildFunnel(m);
    return {
      timezone: m.timezone,
      summary: m.summary,
      conversions: m.conversions,
      timing: m.timing,
      trends,
      funnel,
      interviewOutcomes: m.interviewOutcomeDist,
      companyDistribution: m.companyDistribution,
      locationDistribution: m.locationDistribution,
    };
  }

  async getSourcePerformance(
    userId: string,
    filter: AnalyticsFilterDto = {},
  ): Promise<SourcePerformanceItem[]> {
    const dataset = await this.loadDataset(userId, filter);
    const map = new Map<
      string,
      {
        sourceId: string | null;
        sourceName: string;
        totalApplied: number;
        interviews: number;
        offers: number;
      }
    >();

    for (const app of dataset.applications) {
      if (!isSubmittedForConversions(app)) {
        continue;
      }
      const key = app.jobSource?.id ?? 'unspecified';
      const entry = map.get(key) ?? {
        sourceId: app.jobSource?.id ?? null,
        sourceName: app.jobSource?.name ?? 'Unspecified',
        totalApplied: 0,
        interviews: 0,
        offers: 0,
      };
      entry.totalApplied += 1;
      if (hasReachedInterviewStage(app)) {
        entry.interviews += 1;
      }
      if (hasReachedOfferStage(app)) {
        entry.offers += 1;
      }
      map.set(key, entry);
    }

    return [...map.values()]
      .sort((a, b) => b.totalApplied - a.totalApplied)
      .map((s) => ({
        ...s,
        interviewRatePct: pct(s.interviews, s.totalApplied),
        offerRatePct: pct(s.offers, s.totalApplied),
      }));
  }

  async getStatusDuration(
    userId: string,
    filter: AnalyticsFilterDto = {},
  ): Promise<StatusDurationItem[]> {
    const dataset = await this.loadDataset(userId, filter);
    const nowMs = Date.now();
    const durations = new Map<
      string,
      {
        statusId: string;
        statusName: string;
        category: StatusCategory;
        color: string;
        daysList: number[];
      }
    >();

    for (const app of dataset.applications) {
      const history = app.statusHistory;
      if (history.length === 0) continue;

      for (let i = 0; i < history.length; i += 1) {
        const current = history[i]!;
        const next = history[i + 1];
        const endMs = next ? next.changedAt.getTime() : nowMs;
        if (!next && app.currentStatus.isTerminal) {
          continue;
        }
        const days = Math.max(0, endMs - current.changedAt.getTime()) / 86_400_000;
        const entry = durations.get(current.newStatus.id) ?? {
          statusId: current.newStatus.id,
          statusName: current.newStatus.name,
          category: current.newStatus.category as StatusCategory,
          color: current.newStatus.color,
          daysList: [],
        };
        entry.daysList.push(days);
        durations.set(current.newStatus.id, entry);
      }
    }

    return [...durations.values()].map((d) => ({
      statusId: d.statusId,
      statusName: d.statusName,
      category: d.category,
      color: d.color,
      avgDays: avgOrNull(d.daysList) ?? 0,
      sampleCount: d.daysList.length,
    }));
  }
}
