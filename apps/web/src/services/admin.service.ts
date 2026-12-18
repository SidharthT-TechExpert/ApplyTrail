import type {
  AccountStatus,
  AdminAuditLogItem,
  AdminImportExportJobItem,
  AdminNotificationLogItem,
  AdminOverviewResponse,
  AdminQueueSummaryItem,
  AdminSystemConfigResponse,
  AdminUserListItem,
  HealthStatusResponse,
  PaginatedResponse,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export function getAdminOverview(): Promise<AdminOverviewResponse> {
  return apiClient<AdminOverviewResponse>('/admin/overview');
}

export interface AdminUsersParams {
  q?: string;
  accountStatus?: AccountStatus;
  page?: number;
  limit?: number;
}

export function listAdminUsers(
  params: AdminUsersParams = {},
): Promise<PaginatedResponse<AdminUserListItem>> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiClient<PaginatedResponse<AdminUserListItem>>(`/admin/users${suffix}`);
}

export function updateAdminUserStatus(
  id: string,
  payload: { accountStatus: AccountStatus; reason?: string },
): Promise<AdminUserListItem> {
  return apiClient<AdminUserListItem>(`/admin/users/${id}/status`, {
    method: 'PATCH',
    body: payload,
  });
}

export function listAdminAuditLogs(
  params: {
    action?: string;
    entityType?: string;
    page?: number;
  } = {},
): Promise<PaginatedResponse<AdminAuditLogItem>> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') qs.set(k, String(v));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiClient<PaginatedResponse<AdminAuditLogItem>>(`/admin/audit-logs${suffix}`);
}

export function getAdminSystemHealth(): Promise<HealthStatusResponse> {
  return apiClient<HealthStatusResponse>('/admin/system/health');
}

export function getAdminQueues(): Promise<AdminQueueSummaryItem[]> {
  return apiClient<AdminQueueSummaryItem[]>('/admin/queues');
}

export function listAdminNotifications(
  page = 1,
): Promise<PaginatedResponse<AdminNotificationLogItem>> {
  return apiClient<PaginatedResponse<AdminNotificationLogItem>>(
    `/admin/notifications?page=${page}`,
  );
}

export function listAdminImportExportJobs(
  page = 1,
): Promise<PaginatedResponse<AdminImportExportJobItem>> {
  return apiClient<PaginatedResponse<AdminImportExportJobItem>>(
    `/admin/import-export/jobs?page=${page}`,
  );
}

export function getAdminConfig(): Promise<AdminSystemConfigResponse> {
  return apiClient<AdminSystemConfigResponse>('/admin/config');
}
