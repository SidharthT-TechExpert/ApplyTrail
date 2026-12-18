import type {
  BackupCreateResponse,
  CsvExportRequest,
  CsvExportResponse,
  CsvImportResponse,
  ImportExportJobItem,
  PaginatedResponse,
  RestoreBackupResponse,
} from '@jobtrack/shared';
import { apiClient } from '@/lib/api-client';

export interface CsvImportPayload {
  csvText: string;
  mode: 'preview' | 'commit';
  mapping?: Record<string, string>;
  skipDuplicates?: boolean;
}

export function importCsv(payload: CsvImportPayload): Promise<CsvImportResponse> {
  return apiClient<CsvImportResponse>('/import-export/csv/import', {
    method: 'POST',
    body: payload,
  });
}

export function exportCsv(payload: CsvExportRequest): Promise<CsvExportResponse> {
  return apiClient<CsvExportResponse>('/import-export/csv/export', {
    method: 'POST',
    body: payload,
  });
}

export function createBackup(format: 'json' | 'zip' = 'zip'): Promise<BackupCreateResponse> {
  return apiClient<BackupCreateResponse>('/import-export/backup', {
    method: 'POST',
    body: { format },
  });
}

export interface RestoreBackupPayload {
  format?: 'json' | 'zip';
  contentBase64: string;
  mode: 'preview' | 'commit';
  confirm?: boolean;
}

export function restoreBackup(payload: RestoreBackupPayload): Promise<RestoreBackupResponse> {
  return apiClient<RestoreBackupResponse>('/import-export/restore', {
    method: 'POST',
    body: payload,
  });
}

export function listImportExportJobs(page = 1): Promise<PaginatedResponse<ImportExportJobItem>> {
  return apiClient<PaginatedResponse<ImportExportJobItem>>(`/import-export/jobs?page=${page}`);
}
