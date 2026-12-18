import type {
  AnalyticsOverviewResponse,
  DashboardFilterParams,
  DashboardFunnelResponse,
  DashboardOverviewResponse,
  DashboardTrendsResponse,
  SourcePerformanceItem,
  StatusDurationItem,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

function buildFilterQuery(params: DashboardFilterParams): string {
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== '') {
      qs.set(key, String(val));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export function getDashboardOverview(
  params: DashboardFilterParams = {},
): Promise<DashboardOverviewResponse> {
  return apiClient<DashboardOverviewResponse>(`/dashboard/overview${buildFilterQuery(params)}`);
}

export function getDashboardTrends(
  params: DashboardFilterParams = {},
): Promise<DashboardTrendsResponse> {
  return apiClient<DashboardTrendsResponse>(`/dashboard/trends${buildFilterQuery(params)}`);
}

export function getDashboardFunnel(
  params: DashboardFilterParams = {},
): Promise<DashboardFunnelResponse> {
  return apiClient<DashboardFunnelResponse>(`/dashboard/funnel${buildFilterQuery(params)}`);
}

export function getAnalyticsOverview(
  params: DashboardFilterParams = {},
): Promise<AnalyticsOverviewResponse> {
  return apiClient<AnalyticsOverviewResponse>(`/analytics/overview${buildFilterQuery(params)}`);
}

export function getAnalyticsSources(
  params: DashboardFilterParams = {},
): Promise<SourcePerformanceItem[]> {
  return apiClient<SourcePerformanceItem[]>(`/analytics/sources${buildFilterQuery(params)}`);
}

export function getAnalyticsStatusDuration(
  params: DashboardFilterParams = {},
): Promise<StatusDurationItem[]> {
  return apiClient<StatusDurationItem[]>(`/analytics/status-duration${buildFilterQuery(params)}`);
}
