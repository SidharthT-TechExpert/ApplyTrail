import type { DashboardFilterParams } from '@jobtrack/shared';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  getAnalyticsOverview,
  getAnalyticsSources,
  getAnalyticsStatusDuration,
  getDashboardFunnel,
  getDashboardOverview,
  getDashboardTrends,
} from '@/services/analytics.service';

export function useDashboardOverviewQuery(filters: DashboardFilterParams = {}) {
  return useQuery({
    queryKey: queryKeys.dashboard.overview(filters as Record<string, unknown>),
    queryFn: () => getDashboardOverview(filters),
  });
}

export function useDashboardTrendsQuery(
  filters: DashboardFilterParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.dashboard.trends(filters as Record<string, unknown>),
    queryFn: () => getDashboardTrends(filters),
    enabled: options?.enabled ?? true,
  });
}

export function useDashboardFunnelQuery(
  filters: DashboardFilterParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: queryKeys.dashboard.funnel(filters as Record<string, unknown>),
    queryFn: () => getDashboardFunnel(filters),
    enabled: options?.enabled ?? true,
  });
}

export function useAnalyticsOverviewQuery(filters: DashboardFilterParams = {}) {
  return useQuery({
    queryKey: queryKeys.analytics.overview(filters as Record<string, unknown>),
    queryFn: () => getAnalyticsOverview(filters),
  });
}

export function useAnalyticsSourcesQuery(filters: DashboardFilterParams = {}) {
  return useQuery({
    queryKey: queryKeys.analytics.sources(filters as Record<string, unknown>),
    queryFn: () => getAnalyticsSources(filters),
  });
}

export function useAnalyticsStatusDurationQuery(filters: DashboardFilterParams = {}) {
  return useQuery({
    queryKey: queryKeys.analytics.statusDuration(filters as Record<string, unknown>),
    queryFn: () => getAnalyticsStatusDuration(filters),
  });
}
