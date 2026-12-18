import type { DashboardFilterParams } from '@jobtrack/shared';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SimpleBarChart, TrendAreaChart } from '@/components/charts/AnalyticsCharts';
import { AnalyticsFilterBar } from '@/components/shared/FilterPanel';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SystemHealthStatusCard } from '@/features/dashboard/OverviewPages';
import {
  useDashboardFunnelQuery,
  useDashboardOverviewQuery,
  useDashboardTrendsQuery,
} from '@/hooks/use-analytics';
import { formatDateOnly } from '@/lib/date-utils';

export function DashboardPage() {
  const [filters, setFilters] = useState<DashboardFilterParams>({ preset: 'all' });
  const [trendGranularity, setTrendGranularity] = useState<'weekly' | 'monthly'>('weekly');

  const overviewQuery = useDashboardOverviewQuery(filters);
  const trendsQuery = useDashboardTrendsQuery(filters);
  const funnelQuery = useDashboardFunnelQuery(filters);

  const overview = overviewQuery.data;
  const trends = trendsQuery.data;
  const funnel = funnelQuery.data;

  const summaryCards = overview
    ? [
        { label: 'Total Applications', value: overview.summary.totalApplications },
        { label: 'Jobs Saved', value: overview.summary.jobsSaved },
        { label: 'Jobs Applied', value: overview.summary.jobsApplied },
        { label: 'In Progress', value: overview.summary.applicationsInProgress },
        { label: 'Interviews Scheduled', value: overview.summary.interviewsScheduled },
        { label: 'Upcoming Interviews', value: overview.summary.upcomingInterviews },
        { label: 'Offers Received', value: overview.summary.offersReceived },
        { label: 'Rejected', value: overview.summary.rejectedApplications },
        { label: 'Pending Responses', value: overview.summary.pendingResponses },
        { label: 'Follow-ups Due', value: overview.summary.followUpsDue },
        { label: 'No Response', value: overview.summary.applicationsWithNoResponse },
        { label: 'Archived', value: overview.summary.archivedApplications },
      ]
    : [];

  const weeklyPct = Math.min(100, Math.max(0, overview?.goals.weeklyPct ?? 0));
  const monthlyPct = Math.min(100, Math.max(0, overview?.goals.monthlyPct ?? 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Personal ATS Workspace</h1>
          <p className="text-sm text-muted-foreground">
            Live job-search pipeline metrics, conversion rates, and upcoming follow-ups.
          </p>
        </div>
        {overview && <Badge variant="outline">TZ: {overview.timezone}</Badge>}
      </div>

      <AnalyticsFilterBar filters={filters} onChange={setFilters} />

      {overviewQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : overviewQuery.isError || !overview ? (
        <ErrorState
          message="Unable to load dashboard metrics."
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {summaryCards.map((card) => (
              <Card key={card.label}>
                <CardContent className="p-4">
                  <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{card.value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Conversion Metrics</CardTitle>
                <CardDescription>
                  Denominator: {overview.conversions.submittedDenominator} submitted jobs
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Response Rate</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {overview.conversions.responseRatePct}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Interview Rate</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {overview.conversions.interviewConversionRatePct}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Offer Rate</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {overview.conversions.offerConversionRatePct}%
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Rejection Rate</p>
                  <p className="text-lg font-semibold tabular-nums">
                    {overview.conversions.rejectionRatePct}%
                  </p>
                </div>
                <div className="col-span-2 border-t pt-2 text-xs text-muted-foreground">
                  Avg time to first response:{' '}
                  <span className="font-medium text-foreground">
                    {overview.timing.avgTimeToFirstResponseDays !== null
                      ? `${overview.timing.avgTimeToFirstResponseDays} days`
                      : 'N/A'}
                  </span>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Goal Progress</CardTitle>
                <CardDescription>
                  Submitted applications against weekly/monthly pace
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>Weekly Target</span>
                    <span className="font-medium">
                      {overview.goals.weeklyApplied} / {overview.goals.weeklyTarget} (
                      {overview.goals.weeklyPct}%)
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Weekly goal progress"
                    aria-valuenow={weeklyPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full bg-primary transition-all"
                      style={{ width: `${weeklyPct}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span>Monthly Target</span>
                    <span className="font-medium">
                      {overview.goals.monthlyApplied} / {overview.goals.monthlyTarget} (
                      {overview.goals.monthlyPct}%)
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Monthly goal progress"
                    aria-valuenow={monthlyPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{ width: `${monthlyPct}%` }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Needs Follow-up</CardTitle>
                <CardDescription>Applications waiting &gt;= 5 days without update</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {overview.followUpAttention.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No stale applications right now.</p>
                ) : (
                  overview.followUpAttention.slice(0, 4).map((item) => (
                    <Link
                      key={item.id}
                      to={`/applications/${item.id}`}
                      className="flex items-center justify-between rounded-md border px-2.5 py-2 text-xs hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{item.companyName}</p>
                        <p className="truncate text-muted-foreground">
                          {item.jobTitle} · {formatDateOnly(item.appliedAt, overview.timezone)}
                        </p>
                      </div>
                      <Badge variant="outline" className="ml-2 shrink-0">
                        {item.daysSinceStatusChange}d
                      </Badge>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                <div>
                  <CardTitle>Application Trends</CardTitle>
                  <CardDescription>Applied, interview, and offer trajectory</CardDescription>
                </div>
                <div
                  role="group"
                  aria-label="Trend granularity"
                  className="inline-flex rounded-md border bg-muted p-0.5 text-xs"
                >
                  <button
                    type="button"
                    aria-pressed={trendGranularity === 'weekly'}
                    onClick={() => setTrendGranularity('weekly')}
                    className={`rounded px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      trendGranularity === 'weekly' ? 'bg-card font-medium shadow-sm' : ''
                    }`}
                  >
                    Weekly
                  </button>
                  <button
                    type="button"
                    aria-pressed={trendGranularity === 'monthly'}
                    onClick={() => setTrendGranularity('monthly')}
                    className={`rounded px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      trendGranularity === 'monthly' ? 'bg-card font-medium shadow-sm' : ''
                    }`}
                  >
                    Monthly
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                {trendsQuery.isLoading ? (
                  <LoadingSkeleton rows={3} />
                ) : trendsQuery.isError ? (
                  <ErrorState
                    message="Unable to load trend series."
                    onRetry={() => {
                      void trendsQuery.refetch();
                    }}
                  />
                ) : (
                  <TrendAreaChart
                    data={
                      trendGranularity === 'weekly'
                        ? (trends?.weekly ?? [])
                        : (trends?.monthly ?? [])
                    }
                  />
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                <div>
                  <CardTitle>Application Funnel</CardTitle>
                  <CardDescription>
                    Submitted to offer pipeline ({funnel?.excludedSavedAndWithdrawn ?? 0}{' '}
                    saved/withdrawn excluded)
                  </CardDescription>
                </div>
                <Link
                  to="/analytics"
                  className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Full analytics <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </CardHeader>
              <CardContent>
                {funnelQuery.isLoading ? (
                  <LoadingSkeleton rows={3} />
                ) : funnelQuery.isError ? (
                  <ErrorState
                    message="Unable to load funnel data."
                    onRetry={() => {
                      void funnelQuery.refetch();
                    }}
                  />
                ) : (
                  <SimpleBarChart
                    data={(funnel?.stages ?? []).map((s) => ({ label: s.stage, value: s.count }))}
                    valueLabel="Applications"
                    barColor="#0d9488"
                  />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Status Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <SimpleBarChart
                  data={overview.statusDistribution.map((d) => ({
                    label: d.label,
                    value: d.count,
                  }))}
                  height={200}
                />
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Top Companies</CardTitle>
              </CardHeader>
              <CardContent>
                <SimpleBarChart
                  data={overview.companyDistribution.slice(0, 6).map((d) => ({
                    label: d.label,
                    value: d.count,
                  }))}
                  barColor="#4f46e5"
                  height={200}
                />
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Locations</CardTitle>
              </CardHeader>
              <CardContent>
                <SimpleBarChart
                  data={overview.locationDistribution.slice(0, 6).map((d) => ({
                    label: d.label,
                    value: d.count,
                  }))}
                  barColor="#0284c7"
                  height={200}
                />
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <SystemHealthStatusCard />
    </div>
  );
}
