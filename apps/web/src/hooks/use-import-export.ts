import type { CsvExportRequest } from '@jobtrack/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import {
  createBackup,
  type CsvImportPayload,
  exportCsv,
  importCsv,
  listImportExportJobs,
  restoreBackup,
  type RestoreBackupPayload,
} from '@/services/import-export.service';

export function useImportExportJobsQuery(page = 1) {
  return useQuery({
    queryKey: queryKeys.importExport.jobs(page),
    queryFn: () => listImportExportJobs(page),
  });
}

export function useCsvImportMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CsvImportPayload) => importCsv(payload),
    onSuccess: (res) => {
      if (res.mode === 'commit') {
        void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
        void qc.invalidateQueries({ queryKey: queryKeys.jobSources.all });
        void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
        void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
        void qc.invalidateQueries({ queryKey: queryKeys.importExport.all });
      }
    },
  });
}

export function useCsvExportMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CsvExportRequest) => exportCsv(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.importExport.all });
    },
  });
}

export function useCreateBackupMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (format: 'json' | 'zip' = 'zip') => createBackup(format),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.importExport.all });
    },
  });
}

export function useRestoreBackupMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: RestoreBackupPayload) => restoreBackup(payload),
    onSuccess: (res) => {
      if (res.mode === 'commit') {
        void qc.invalidateQueries({ queryKey: queryKeys.applications.all });
        void qc.invalidateQueries({ queryKey: queryKeys.statuses.all });
        void qc.invalidateQueries({ queryKey: queryKeys.jobSources.all });
        void qc.invalidateQueries({ queryKey: queryKeys.tags.all });
        void qc.invalidateQueries({ queryKey: queryKeys.preferences.me() });
        void qc.invalidateQueries({ queryKey: queryKeys.interviews.all });
        void qc.invalidateQueries({ queryKey: queryKeys.reminders.all });
        void qc.invalidateQueries({ queryKey: queryKeys.dashboard.all });
        void qc.invalidateQueries({ queryKey: queryKeys.analytics.all });
        void qc.invalidateQueries({ queryKey: queryKeys.importExport.all });
      }
    },
  });
}
