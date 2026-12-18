import type { AccountStatus } from '@jobtrack/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  type AdminUsersParams,
  getAdminConfig,
  getAdminOverview,
  getAdminQueues,
  getAdminSystemHealth,
  listAdminAuditLogs,
  listAdminImportExportJobs,
  listAdminNotifications,
  listAdminUsers,
  updateAdminUserStatus,
} from '@/services/admin.service';

export function useAdminOverviewQuery() {
  return useQuery({
    queryKey: queryKeys.admin.overview(),
    queryFn: getAdminOverview,
  });
}

export function useAdminUsersQuery(params: AdminUsersParams = {}) {
  return useQuery({
    queryKey: queryKeys.admin.users(params as Record<string, unknown>),
    queryFn: () => listAdminUsers(params),
  });
}

export function useUpdateAdminUserStatusMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      accountStatus,
      reason,
    }: {
      id: string;
      accountStatus: AccountStatus;
      reason?: string;
    }) => updateAdminUserStatus(id, { accountStatus, reason }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
  });
}

export function useAdminAuditLogsQuery(
  params: { action?: string; entityType?: string; page?: number } = {},
) {
  return useQuery({
    queryKey: queryKeys.admin.auditLogs(params as Record<string, unknown>),
    queryFn: () => listAdminAuditLogs(params),
  });
}

export function useAdminSystemHealthQuery() {
  return useQuery({
    queryKey: queryKeys.admin.health(),
    queryFn: getAdminSystemHealth,
  });
}

export function useAdminQueuesQuery() {
  return useQuery({
    queryKey: queryKeys.admin.queues(),
    queryFn: getAdminQueues,
  });
}

export function useAdminNotificationsQuery(page = 1) {
  return useQuery({
    queryKey: queryKeys.admin.notifications(page),
    queryFn: () => listAdminNotifications(page),
  });
}

export function useAdminImportExportJobsQuery(page = 1) {
  return useQuery({
    queryKey: queryKeys.admin.importExportJobs(page),
    queryFn: () => listAdminImportExportJobs(page),
  });
}

export function useAdminConfigQuery() {
  return useQuery({
    queryKey: queryKeys.admin.config(),
    queryFn: getAdminConfig,
  });
}
