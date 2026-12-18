import type { DashboardFilterParams } from '@jobtrack/shared';
import { useState } from 'react';
import { SimpleBarChart, TrendAreaChart } from '@/components/charts/AnalyticsCharts';
import { AnalyticsFilterBar } from '@/components/shared/FilterPanel';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  useAnalyticsOverviewQuery,
  useAnalyticsSourcesQuery,
  useAnalyticsStatusDurationQuery,
} from '@/hooks/use-analytics';

export function AnalyticsPage() {
  const [filters, setFilters] = useState<DashboardFilterParams>({ preset: 'all' });

  const overviewQuery = useAnalyticsOverviewQuery(filters);
  const sourcesQuery = useAnalyticsSourcesQuery(filters);
  const durationsQuery = useAnalyticsStatusDurationQuery(filters);

  const data = overviewQuery.data;
  const sources = sourcesQuery.data ?? [];
  const durations = durationsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Analytics & Reports</h1>
          <p className="text-sm text-muted-foreground">
            Real database metrics with transparent conversion definitions.
          </p>
        </div>
        {data && <Badge variant="outline">TZ: {data.timezone}</Badge>}
      </div>

      <AnalyticsFilterBar filters={filters} onChange={setFilters} />

      {overviewQuery.isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : overviewQuery.isError || !data ? (
        <ErrorState
          message="Unable to load analytics."
          onRetry={() => {
            void overviewQuery.refetch();
          }}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Saved</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{data.summary.jobsSaved}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Submitted</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.conversions.submittedDenominator}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Response Rate</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.conversions.responseRatePct}%
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Interview Conv.</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.conversions.interviewConversionRatePct}%
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Offer Conv.</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.conversions.offerConversionRatePct}%
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Avg First Response</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">
                  {data.timing.avgTimeToFirstResponseDays !== null
                    ? `${data.timing.avgTimeToFirstResponseDays}d`
                    : 'N/A'}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Documented Conversion Formulas</CardTitle>
              <CardDescription>
                Saved and withdrawn applications are excluded so conversion rates stay undistorted.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-xs text-muted-foreground md:grid-cols-2">
              <p>
                <strong className="text-foreground">Denominator:</strong>{' '}
                {data.conversions.formulaDefinitions.denominator}
              </p>
              <p>
                <strong className="text-foreground">Response Rate:</strong>{' '}
                {data.conversions.formulaDefinitions.responseRate}
              </p>
              <p>
                <strong className="text-foreground">Interview Rate:</strong>{' '}
                {data.conversions.formulaDefinitions.interviewConversionRate}
              </p>
              <p>
                <strong className="text-foreground">Offer Rate:</strong>{' '}
                {data.conversions.formulaDefinitions.offerConversionRate}
              </p>
              <p>
                <strong className="text-foreground">Rejection Rate:</strong>{' '}
                {data.conversions.formulaDefinitions.rejectionRate}
              </p>
              <p>
                <strong className="text-foreground">Avg Time to Interview / Offer:</strong>{' '}
                {data.timing.avgTimeToInterviewDays !== null
                  ? `${data.timing.avgTimeToInterviewDays}d`
                  : 'N/A'}{' '}
                /{' '}
                {data.timing.avgTimeToOfferDays !== null
                  ? `${data.timing.avgTimeToOfferDays}d`
                  : 'N/A'}
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Applications Over Time (Monthly)</CardTitle>
              </CardHeader>
              <CardContent>
                <TrendAreaChart data={data.trends.monthly} />
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Pipeline Funnel</CardTitle>
              </CardHeader>
              <CardContent>
                <SimpleBarChart
                  data={data.funnel.stages.map((s) => ({ label: s.stage, value: s.count }))}
                  barColor="#0d9488"
                />
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Average Days per Status</CardTitle>
              </CardHeader>
              <CardContent>
                {durationsQuery.isLoading ? (
                  <LoadingSkeleton rows={3} />
                ) : durationsQuery.isError ? (
                  <ErrorState
                    message="Unable to load status duration breakdown."
                    onRetry={() => {
                      void durationsQuery.refetch();
                    }}
                  />
                ) : (
                  <SimpleBarChart
                    data={durations.map((d) => ({ label: d.statusName, value: d.avgDays }))}
                    valueLabel="Avg Days"
                    barColor="#6366f1"
                    allowDecimals
                  />
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-2">
                <CardTitle>Interview Outcomes</CardTitle>
              </CardHeader>
              <CardContent>
                <SimpleBarChart
                  data={data.interviewOutcomes.map((i) => ({ label: i.label, value: i.count }))}
                  barColor="#f59e0b"
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Job Source Effectiveness</CardTitle>
              <CardDescription>Submitted volume and conversion rate by channel</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {sourcesQuery.isLoading ? (
                <LoadingSkeleton rows={3} />
              ) : sourcesQuery.isError ? (
                <ErrorState
                  message="Unable to load job source performance."
                  onRetry={() => {
                    void sourcesQuery.refetch();
                  }}
                />
              ) : sources.length === 0 ? (
                <p className="text-xs text-muted-foreground">No submitted source data available.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead className="border-b text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Source</th>
                      <th className="py-2 pr-4 font-medium">Applied</th>
                      <th className="py-2 pr-4 font-medium">Interviews</th>
                      <th className="py-2 pr-4 font-medium">Interview Rate</th>
                      <th className="py-2 pr-4 font-medium">Offers</th>
                      <th className="py-2 font-medium">Offer Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y text-xs">
                    {sources.map((src) => (
                      <tr key={src.sourceName}>
                        <td className="py-2 pr-4 font-medium">{src.sourceName}</td>
                        <td className="py-2 pr-4 tabular-nums">{src.totalApplied}</td>
                        <td className="py-2 pr-4 tabular-nums">{src.interviews}</td>
                        <td className="py-2 pr-4 tabular-nums">{src.interviewRatePct}%</td>
                        <td className="py-2 pr-4 tabular-nums">{src.offers}</td>
                        <td className="py-2 tabular-nums">{src.offerRatePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
