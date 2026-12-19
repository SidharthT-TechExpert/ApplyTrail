import type { RestoreBackupResponse } from '@jobtrack/shared';
import { ArchiveRestore, Download, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { CsvImportCard } from '@/features/import-export/CsvImportCard';
import { useAuth } from '@/hooks/use-auth';
import {
  useCreateBackupMutation,
  useCsvExportMutation,
  useImportExportJobsQuery,
  useRestoreBackupMutation,
} from '@/hooks/use-import-export';
import { useIsMobile } from '@/hooks/use-media-query';
import { ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/date-utils';
import {
  arrayBufferToBase64,
  base64ToUint8Array,
  readFileAsArrayBuffer,
  triggerDownload,
} from '@/lib/file-utils';

export function ImportExportPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const jobsQuery = useImportExportJobsQuery(1);
  const csvExport = useCsvExportMutation();
  const createBackup = useCreateBackupMutation();
  const restoreBackup = useRestoreBackupMutation();

  const [exportScope, setExportScope] = useState<'all' | 'filtered'>('all');
  const [exportArchiveState, setExportArchiveState] = useState<'active' | 'archived' | 'all'>(
    'all',
  );
  const [exportStatusMsg, setExportStatusMsg] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const [backupFormat, setBackupFormat] = useState<'zip' | 'json'>('zip');
  const [restoreFileB64, setRestoreFileB64] = useState<string | null>(null);
  const [restoreFileFormat, setRestoreFileFormat] = useState<'zip' | 'json'>('zip');
  const [restorePreview, setRestorePreview] = useState<RestoreBackupResponse | null>(null);
  const [restoreResult, setRestoreResult] = useState<RestoreBackupResponse | null>(null);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);

  const handleExportCsv = async () => {
    setExportStatusMsg(null);
    setExportError(null);
    try {
      const res = await csvExport.mutateAsync({
        scope: exportScope,
        ...(exportScope === 'filtered' ? { archiveState: exportArchiveState } : {}),
      });
      triggerDownload(new Blob([res.csvContent], { type: 'text/csv;charset=utf-8' }), res.filename);
      setExportStatusMsg(`Exported ${res.rowCount} applications (${res.filename}).`);
    } catch (err) {
      setExportError(err instanceof ApiClientError ? err.message : 'CSV export failed.');
    }
  };

  const handleCreateBackup = async () => {
    setBackupError(null);
    try {
      const res = await createBackup.mutateAsync(backupFormat);
      const bytes = base64ToUint8Array(res.contentBase64);
      triggerDownload(new Blob([bytes], { type: res.mimeType }), res.filename);
    } catch (err) {
      setBackupError(err instanceof ApiClientError ? err.message : 'Backup generation failed.');
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupError(null);
    setRestorePreview(null);
    setRestoreResult(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_800_000) {
      setBackupError('Backup file exceeds 1.8 MB limit.');
      return;
    }
    const fmt: 'zip' | 'json' = file.name.toLowerCase().endsWith('.json') ? 'json' : 'zip';
    try {
      const buffer = await readFileAsArrayBuffer(file);
      const b64 = arrayBufferToBase64(buffer);
      setRestoreFileFormat(fmt);
      setRestoreFileB64(b64);
      const preview = await restoreBackup.mutateAsync({
        format: fmt,
        contentBase64: b64,
        mode: 'preview',
      });
      setRestorePreview(preview);
    } catch (err) {
      setBackupError(err instanceof ApiClientError ? err.message : 'Invalid backup archive.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreFileB64) return;
    setBackupError(null);
    try {
      const result = await restoreBackup.mutateAsync({
        format: restoreFileFormat,
        contentBase64: restoreFileB64,
        mode: 'commit',
        confirm: true,
      });
      setRestoreResult(result);
      setRestorePreview(null);
      setRestoreConfirmOpen(false);
    } catch (err) {
      setBackupError(err instanceof ApiClientError ? err.message : 'Backup restore failed.');
      setRestoreConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Import / Export & Full Backup</h1>
        <p className="text-sm text-muted-foreground">
          Import tracked jobs from CSV with column mapping, export spreadsheets, or restore full
          versioned backups safely.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <CsvImportCard />

        <div className="min-w-0 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" aria-hidden="true" />
                CSV Export
              </CardTitle>
              <CardDescription>
                Download applications as a formula-safe CSV spreadsheet.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <Select
                  aria-label="CSV export scope"
                  wrapperClassName="w-full sm:w-56"
                  value={exportScope}
                  onChange={(e) => setExportScope(e.target.value as 'all' | 'filtered')}
                >
                  <option value="all">All non-trashed applications</option>
                  <option value="filtered">Filter by lifecycle state</option>
                </Select>
                {exportScope === 'filtered' && (
                  <Select
                    aria-label="Archive state filter"
                    wrapperClassName="w-full sm:w-44"
                    value={exportArchiveState}
                    onChange={(e) =>
                      setExportArchiveState(e.target.value as 'active' | 'archived' | 'all')
                    }
                  >
                    <option value="all">Active & Archived</option>
                    <option value="active">Active Only</option>
                    <option value="archived">Archived Only</option>
                  </Select>
                )}
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  disabled={csvExport.isPending}
                  onClick={() => {
                    void handleExportCsv();
                  }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{csvExport.isPending ? 'Exporting...' : 'Export CSV'}</span>
                </Button>
              </div>
              {exportError && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text"
                >
                  {exportError}
                </div>
              )}
              {exportStatusMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300">{exportStatusMsg}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ArchiveRestore className="h-4 w-4 text-primary" aria-hidden="true" />
                Full Backup & Restore
              </CardTitle>
              <CardDescription>
                Versioned JSON/ZIP backup including companies, status history, interviews,
                reminders, tags, and settings (excluding credentials).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <Select
                  aria-label="Backup format"
                  wrapperClassName="w-full sm:w-56"
                  value={backupFormat}
                  onChange={(e) => setBackupFormat(e.target.value as 'zip' | 'json')}
                >
                  <option value="zip">ZIP Archive (Recommended)</option>
                  <option value="json">Raw JSON (v1.0)</option>
                </Select>
                <Button
                  type="button"
                  className="w-full sm:w-auto"
                  disabled={createBackup.isPending}
                  onClick={() => {
                    void handleCreateBackup();
                  }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{createBackup.isPending ? 'Packaging...' : 'Download Full Backup'}</span>
                </Button>
              </div>

              <div className="border-t pt-3">
                <label className="mb-1 block text-xs font-medium" htmlFor="restore-upload">
                  Restore From Backup (.zip or .json)
                </label>
                <input
                  id="restore-upload"
                  type="file"
                  accept=".zip,.json,application/zip,application/json"
                  onChange={(e) => {
                    void handleRestoreFileChange(e);
                  }}
                  className="block w-full rounded-md text-xs text-muted-foreground file:mr-3 file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              {backupError && (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text"
                >
                  {backupError}
                </div>
              )}

              {restorePreview && (
                <div className="space-y-2 rounded-md border p-3 text-xs">
                  <p className="font-semibold">Restore Preview (v{restorePreview.version})</p>
                  <p className="text-muted-foreground">
                    Will restore {restorePreview.summary.createdApplications} new applications (
                    {restorePreview.summary.skippedDuplicateApplications} existing skipped safely),{' '}
                    {restorePreview.summary.createdInterviews} interviews, and{' '}
                    {restorePreview.summary.createdReminders} reminders.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setRestoreConfirmOpen(true)}
                    disabled={restoreBackup.isPending}
                  >
                    Confirm & Execute Restore
                  </Button>
                </div>
              )}

              {restoreResult && (
                <div className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  Restored {restoreResult.summary.createdApplications} applications,{' '}
                  {restoreResult.summary.createdInterviews} interviews, and{' '}
                  {restoreResult.summary.createdReminders} reminders cleanly.
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle>Recent Import / Export & Backup Jobs</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {jobsQuery.isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : jobsQuery.isError ? (
            <ErrorState
              message="Unable to load job history."
              onRetry={() => {
                void jobsQuery.refetch();
              }}
            />
          ) : (jobsQuery.data?.items ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No import/export or backup jobs run yet.
            </p>
          ) : isMobile ? (
            <div className="space-y-3">
              {(jobsQuery.data?.items ?? []).map((job) => (
                <div key={job.id} className="space-y-1.5 rounded-xl border bg-muted/20 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{job.type}</span>
                    <Badge variant="secondary">{job.status}</Badge>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(job.createdAt, user?.timezone)}
                  </p>
                  <p className="break-words font-mono text-[11px] text-muted-foreground">
                    {Object.entries(job.resultSummary ?? {})
                      .map(([k, v]) => `${k}: ${String(v)}`)
                      .join(' · ') || '—'}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b text-muted-foreground">
                <tr>
                  <th className="whitespace-nowrap py-2 pr-4 font-medium">Type</th>
                  <th className="whitespace-nowrap py-2 pr-4 font-medium">Status</th>
                  <th className="whitespace-nowrap py-2 pr-4 font-medium">Created</th>
                  <th className="py-2 font-medium">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(jobsQuery.data?.items ?? []).map((job) => (
                  <tr key={job.id}>
                    <td className="whitespace-nowrap py-2 pr-4 font-medium">{job.type}</td>
                    <td className="whitespace-nowrap py-2 pr-4">
                      <Badge variant="secondary">{job.status}</Badge>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4">
                      {formatDateTime(job.createdAt, user?.timezone)}
                    </td>
                    <td className="max-w-xs break-words py-2 font-mono text-[11px] text-muted-foreground">
                      {Object.entries(job.resultSummary ?? {})
                        .map(([k, v]) => `${k}: ${String(v)}`)
                        .join(' · ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={restoreConfirmOpen}
        title="Confirm transactional backup restore?"
        description={`Restore ${restorePreview?.summary.createdApplications ?? 0} non-duplicate applications into your workspace without overwriting existing records.`}
        confirmLabel="Restore Data"
        isLoading={restoreBackup.isPending}
        onCancel={() => setRestoreConfirmOpen(false)}
        onConfirm={() => {
          void handleConfirmRestore();
        }}
      />
    </div>
  );
}
