import {
  type ApplicationListItem,
  type DashboardFilterParams,
  ReminderStatus,
} from '@jobtrack/shared';
import {
  BarChart3,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SimpleBarChart, TrendAreaChart } from '@/components/charts/AnalyticsCharts';
import { ApplicationStatusBadge } from '@/components/shared/ApplicationStatusBadge';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { AnalyticsFilterBar } from '@/components/shared/FilterPanel';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { StatusDonutCard } from '@/components/shared/StatusDonutCard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApplicationFormModal } from '@/features/applications/ApplicationFormModal';
import { StatusUpdateDialog } from '@/features/applications/StatusUpdateDialog';
import { SystemHealthStatusCard } from '@/features/dashboard/OverviewPages';
import {
  useDashboardFunnelQuery,
  useDashboardOverviewQuery,
  useDashboardTrendsQuery,
} from '@/hooks/use-analytics';
import { useApplicationsList } from '@/hooks/use-applications';
import { useAuth } from '@/hooks/use-auth';
import { useRemindersQuery } from '@/hooks/use-engagement';
import { useIsMobile } from '@/hooks/use-media-query';
import { formatDateOnly, formatRelativeTime } from '@/lib/date-utils';

export function DashboardPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [filters, setFilters] = useState<DashboardFilterParams>({ preset: 'all' });
  const [showExtended, setShowExtended] = useState(false);
  const [trendGranularity, setTrendGranularity] = useState<'weekly' | 'monthly'>('weekly');
  const [activeBottomTab, setActiveBottomTab] = useState<'applications' | 'followups'>(
    'applications',
  );
  const [tableSearch, setTableSearch] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [statusDialogApp, setStatusDialogApp] = useState<ApplicationListItem | null>(null);

  const overviewQuery = useDashboardOverviewQuery(filters);
  const trendsQuery = useDashboardTrendsQuery(filters, { enabled: showExtended });
  const funnelQuery = useDashboardFunnelQuery(filters, { enabled: showExtended });

  const recentAppsQuery = useApplicationsList({
    q: tableSearch.trim() || undefined,
    archiveState: 'active',
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    limit: 6,
    page: 1,
  });

  const pendingRemindersQuery = useRemindersQuery({ status: ReminderStatus.PENDING });

  const overview = overviewQuery.data;
  const trends = trendsQuery.data;
  const funnel = funnelQuery.data;
  const recentApps = recentAppsQuery.data?.items ?? [];
  const pendingReminders = pendingRemindersQuery.data ?? [];
  const timeZone = overview?.timezone ?? user?.timezone;

  const primaryKpis = overview
    ? [
        {
          label: 'Total Applications',
          value: overview.summary.totalApplications,
          icon: Briefcase,
          iconBg: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
        },
        {
          label: 'In Progress',
          value: overview.summary.applicationsInProgress,
          icon: Send,
          iconBg: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
        },
        {
          label: 'Interviews',
          value: overview.summary.interviewsScheduled,
          icon: Calendar,
          iconBg: 'bg-purple-500/10 text-purple-600 dark:text-purple-300',
        },
        {
          label: 'Offers',
          value: overview.summary.offersReceived,
          icon: CheckCircle2,
          iconBg: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-300',
        },
        {
          label: 'Rejected',
          value: overview.summary.rejectedApplications,
          icon: XCircle,
          iconBg: 'bg-rose-500/10 text-rose-600 dark:text-rose-300',
        },
      ]
    : [];

  const extendedSummaryCards = overview
    ? [
        { label: 'Jobs Saved', value: overview.summary.jobsSaved },
        { label: 'Jobs Applied', value: overview.summary.jobsApplied },
        { label: 'Upcoming Interviews', value: overview.summary.upcomingInterviews },
        { label: 'Pending Responses', value: overview.summary.pendingResponses },
        { label: 'Follow-ups Due', value: overview.summary.followUpsDue },
        { label: 'No Response', value: overview.summary.applicationsWithNoResponse },
        { label: 'Archived', value: overview.summary.archivedApplications },
      ]
    : [];

  const followUpBadgeCount =
    pendingReminders.length > 0
      ? pendingReminders.length
      : Math.max(overview?.summary.followUpsDue ?? 0, overview?.followUpAttention.length ?? 0);

  const handleBottomTabKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      if (e.key === 'Home') {
        setActiveBottomTab('applications');
      } else if (e.key === 'End') {
        setActiveBottomTab('followups');
      } else {
        setActiveBottomTab((prev) => (prev === 'applications' ? 'followups' : 'applications'));
      }
    }
  };

  const weeklyPct = Math.min(100, Math.max(0, overview?.goals.weeklyPct ?? 0));
  const monthlyPct = Math.min(100, Math.max(0, overview?.goals.monthlyPct ?? 0));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Your job application journey at a glance.</p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={() => setShowExtended((prev) => !prev)}
            aria-expanded={showExtended}
          >
            <BarChart3 className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>{showExtended ? 'Hide extended metrics' : 'Extended metrics & goals'}</span>
            {showExtended ? (
              <ChevronUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            )}
          </Button>
          <Button
            type="button"
            className="w-full shadow-sm sm:w-auto"
            onClick={() => setAddModalOpen(true)}
          >
            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
            <span>Add Application</span>
          </Button>
        </div>
      </div>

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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {primaryKpis.map(({ label, value, icon: Icon, iconBg }, index) => (
              <Card
                key={label}
                className={`transition-shadow hover:shadow-md ${
                  index === 0 ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <CardContent className="flex items-center gap-3.5 p-4">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
                    <p className="mt-0.5 text-2xl font-bold tabular-nums tracking-tight">{value}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <StatusDonutCard
              totalApplications={overview.summary.totalApplications}
              items={overview.statusDistribution}
            />

            <Card className="min-w-0">
              <CardHeader className="flex flex-row items-center justify-between pb-3">
                <CardTitle className="text-base font-semibold">Recent Updates</CardTitle>
                <Link
                  to="/applications"
                  className="text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  View All
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {recentAppsQuery.isLoading ? (
                  <LoadingSkeleton rows={3} />
                ) : recentApps.length === 0 ? (
                  <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed text-center">
                    <p className="text-sm font-medium">No recent status updates</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Status transitions and edits will appear here automatically.
                    </p>
                  </div>
                ) : (
                  recentApps.slice(0, 4).map((app) => (
                    <Link
                      key={app.id}
                      to={`/applications/${app.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:border-border hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <CompanyAvatar name={app.company.name} className="h-9 w-9 shrink-0" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {app.company.name}{' '}
                            <span className="font-normal text-muted-foreground">
                              — {app.jobTitle}
                            </span>
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            <span>Status updated to</span>
                            <ApplicationStatusBadge status={app.currentStatus} />
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatRelativeTime(app.statusChangedAt)}
                      </span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-col gap-3 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                className="flex flex-wrap items-center gap-3 sm:gap-5"
                role="tablist"
                aria-label="Dashboard lists"
              >
                <button
                  id="dashboard-tab-applications"
                  type="button"
                  role="tab"
                  tabIndex={activeBottomTab === 'applications' ? 0 : -1}
                  aria-selected={activeBottomTab === 'applications'}
                  aria-controls="dashboard-bottom-panel"
                  onClick={() => setActiveBottomTab('applications')}
                  onKeyDown={handleBottomTabKeyDown}
                  className={`border-b-2 pb-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    activeBottomTab === 'applications'
                      ? 'border-primary font-semibold text-foreground'
                      : 'border-transparent font-medium text-muted-foreground hover:text-foreground'
                  }`}
                >
                  My Applications
                </button>
                <button
                  id="dashboard-tab-followups"
                  type="button"
                  role="tab"
                  tabIndex={activeBottomTab === 'followups' ? 0 : -1}
                  aria-selected={activeBottomTab === 'followups'}
                  aria-controls="dashboard-bottom-panel"
                  onClick={() => setActiveBottomTab('followups')}
                  onKeyDown={handleBottomTabKeyDown}
                  className={`border-b-2 pb-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    activeBottomTab === 'followups'
                      ? 'border-primary font-semibold text-foreground'
                      : 'border-transparent font-medium text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Upcoming Follow-ups ({followUpBadgeCount})
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:w-56">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Search applications..."
                    aria-label="Filter recent applications"
                    className="h-8 rounded-lg pl-8 text-xs"
                  />
                </div>
                <Link
                  to="/applications"
                  aria-label="Open full applications filters"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border bg-card text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </CardHeader>

            <CardContent
              id="dashboard-bottom-panel"
              role="tabpanel"
              aria-labelledby={
                activeBottomTab === 'applications'
                  ? 'dashboard-tab-applications'
                  : 'dashboard-tab-followups'
              }
              className="p-0"
            >
              {activeBottomTab === 'applications' ? (
                recentAppsQuery.isLoading ? (
                  <div className="p-4">
                    <LoadingSkeleton rows={4} />
                  </div>
                ) : recentApps.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="text-sm font-medium">No applications match your filter</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Try clearing the search box or add a new application.
                    </p>
                  </div>
                ) : isMobile ? (
                  <div className="divide-y">
                    {recentApps.map((app) => (
                      <div key={app.id} className="space-y-2.5 p-3.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <CompanyAvatar
                              name={app.company.name}
                              className="h-8 w-8 shrink-0 text-xs"
                            />
                            <div className="min-w-0">
                              <Link
                                to={`/applications/${app.id}`}
                                className="block truncate text-sm font-semibold text-foreground hover:text-primary"
                              >
                                {app.jobTitle}
                              </Link>
                              <p className="truncate text-xs text-muted-foreground">
                                {app.company.name}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 shrink-0"
                            aria-label={`Update status for ${app.company.name} ${app.jobTitle}`}
                            onClick={() => setStatusDialogApp(app)}
                          >
                            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <ApplicationStatusBadge status={app.currentStatus} />
                          <span>Applied {formatDateOnly(app.appliedAt, timeZone)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/35 text-xs font-medium text-muted-foreground">
                        <tr>
                          <th className="px-4 py-3">Company</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Applied Date</th>
                          <th className="px-4 py-3">Last Updated</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {recentApps.map((app) => (
                          <tr key={app.id} className="transition-colors hover:bg-muted/30">
                            <td className="whitespace-nowrap px-4 py-3 font-medium">
                              <div className="flex items-center gap-2.5">
                                <CompanyAvatar
                                  name={app.company.name}
                                  className="h-7 w-7 text-[11px]"
                                />
                                <span>{app.company.name}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <Link
                                to={`/applications/${app.id}`}
                                className="font-medium text-foreground hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {app.jobTitle}
                              </Link>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <ApplicationStatusBadge status={app.currentStatus} />
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                              {formatDateOnly(app.appliedAt, timeZone)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                              {formatDateOnly(app.updatedAt, timeZone)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                aria-label={`Update status for ${app.company.name} ${app.jobTitle}`}
                                onClick={() => setStatusDialogApp(app)}
                              >
                                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                <div className="divide-y">
                  {pendingReminders.length === 0 && overview.followUpAttention.length === 0 ? (
                    <div className="p-8 text-center text-xs text-muted-foreground">
                      No upcoming follow-ups due right now.
                    </div>
                  ) : pendingReminders.length > 0 ? (
                    pendingReminders.slice(0, 6).map((rem) => (
                      <Link
                        key={rem.id}
                        to={`/applications/${rem.applicationId}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{rem.title}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {rem.companyName} — {rem.jobTitle}
                          </p>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                          Due {formatDateOnly(rem.dueAt, timeZone)}
                        </Badge>
                      </Link>
                    ))
                  ) : (
                    overview.followUpAttention.map((item) => (
                      <Link
                        key={item.id}
                        to={`/applications/${item.id}`}
                        className="flex items-center justify-between gap-3 px-4 py-3 text-sm hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{item.companyName}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.jobTitle} · Applied {formatDateOnly(item.appliedAt, timeZone)}
                          </p>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                          {item.daysSinceStatusChange}d waiting
                        </Badge>
                      </Link>
                    ))
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {showExtended && (
            <div className="space-y-5 rounded-2xl border bg-card/50 p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">Extended Metrics, Goals & Trends</h2>
                  <p className="text-xs text-muted-foreground">
                    Filter across date ranges, job sources, work modes, and locations.
                  </p>
                </div>
                <Badge variant="outline">TZ: {overview.timezone}</Badge>
              </div>

              <AnalyticsFilterBar filters={filters} onChange={setFilters} />

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                {extendedSummaryCards.map((card) => (
                  <Card key={card.label}>
                    <CardContent className="p-3.5">
                      <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums">{card.value}</p>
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
                  </CardContent>
                </Card>

                <Card className="min-w-0">
                  <CardHeader className="pb-2">
                    <CardTitle>Goal Progress</CardTitle>
                    <CardDescription>Weekly and monthly submission pace</CardDescription>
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
                    <CardDescription>Applications waiting ≥ 5 days without update</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {overview.followUpAttention.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No stale applications right now.
                      </p>
                    ) : (
                      overview.followUpAttention.slice(0, 4).map((item) => (
                        <Link
                          key={item.id}
                          to={`/applications/${item.id}`}
                          className="flex items-center justify-between rounded-md border px-2.5 py-2 text-xs hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium">{item.companyName}</p>
                            <p className="truncate text-muted-foreground">{item.jobTitle}</p>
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
                        className={`rounded px-2 py-1 ${
                          trendGranularity === 'weekly' ? 'bg-card font-medium shadow-sm' : ''
                        }`}
                      >
                        Weekly
                      </button>
                      <button
                        type="button"
                        aria-pressed={trendGranularity === 'monthly'}
                        onClick={() => setTrendGranularity('monthly')}
                        className={`rounded px-2 py-1 ${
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
                  <CardHeader className="pb-2">
                    <CardTitle>Application Funnel</CardTitle>
                    <CardDescription>
                      Submitted to offer pipeline ({funnel?.excludedSavedAndWithdrawn ?? 0}{' '}
                      saved/withdrawn excluded)
                    </CardDescription>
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
                        data={(funnel?.stages ?? []).map((s) => ({
                          label: s.stage,
                          value: s.count,
                        }))}
                        valueLabel="Applications"
                        barColor="#5B46E5"
                      />
                    )}
                  </CardContent>
                </Card>
              </div>

              <SystemHealthStatusCard />
            </div>
          )}
        </>
      )}

      {addModalOpen && (
        <ApplicationFormModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />
      )}

      {statusDialogApp && (
        <StatusUpdateDialog
          open={Boolean(statusDialogApp)}
          applicationId={statusDialogApp.id}
          currentStatusId={statusDialogApp.currentStatus.id}
          applicationTitle={`${statusDialogApp.company.name} — ${statusDialogApp.jobTitle}`}
          onClose={() => setStatusDialogApp(null)}
        />
      )}
    </div>
  );
}
