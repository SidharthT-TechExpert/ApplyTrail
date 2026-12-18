import { ImportExportStatus, ImportExportType } from '@jobtrack/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ImportExportPage } from '@/features/import-export/ImportExportPage';

vi.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({ user: { id: 'u1', timezone: 'Asia/Kolkata' } }),
}));

const importMutate = vi.fn().mockResolvedValue({
  mode: 'preview',
  jobId: null,
  headers: ['Company', 'Role'],
  suggestedMapping: { companyName: 'Company', jobTitle: 'Role' },
  totalRows: 2,
  validCount: 1,
  invalidRows: [{ rowNumber: 3, reason: 'Missing required jobTitle', raw: {} }],
  duplicates: [],
  previewRows: [],
  importedCount: 0,
  skippedDuplicateCount: 0,
});

const restoreMutate = vi.fn().mockResolvedValue({
  mode: 'preview',
  jobId: null,
  version: '1.0',
  exportedAt: '2026-12-18T00:00:00.000Z',
  summary: {
    companiesInBackup: 1,
    applicationsInBackup: 2,
    interviewsInBackup: 1,
    remindersInBackup: 1,
    tagsInBackup: 0,
    createdCompanies: 1,
    createdApplications: 2,
    skippedDuplicateApplications: 0,
    createdInterviews: 1,
    createdReminders: 1,
    createdTags: 0,
  },
});

vi.mock('@/hooks/use-import-export', () => ({
  useImportExportJobsQuery: () => ({
    data: {
      items: [
        {
          id: 'job-1',
          type: ImportExportType.CSV_EXPORT,
          status: ImportExportStatus.COMPLETED,
          resultSummary: { rowCount: 4 },
          errorSummary: null,
          createdAt: '2026-12-18T00:00:00.000Z',
          completedAt: '2026-12-18T00:00:01.000Z',
        },
      ],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCsvImportMutation: () => ({ mutateAsync: importMutate, isPending: false }),
  useCsvExportMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateBackupMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useRestoreBackupMutation: () => ({ mutateAsync: restoreMutate, isPending: false }),
}));

describe('Phase 7 ImportExportPage', () => {
  it('displays CSV validation report after upload and requires confirmation for backup restore', async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <ImportExportPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('CSV_EXPORT')).toBeInTheDocument();

    const csvFile = new File(['Company,Role\nAcme,Engineer\nBeta,'], 'jobs.csv', {
      type: 'text/csv',
    });
    const csvInput = screen.getByLabelText(/Select CSV File/i);
    await user.upload(csvInput, csvFile);

    await waitFor(() => {
      expect(screen.getByText(/Invalid Rows Reported/i)).toBeInTheDocument();
      expect(screen.getByText(/Row 3: Missing required jobTitle/i)).toBeInTheDocument();
    });

    const jsonFile = new File(['{"format":"jobtrack-backup","version":"1.0"}'], 'backup.json', {
      type: 'application/json',
    });
    const restoreInput = screen.getByLabelText(/Restore From Backup/i);
    await user.upload(restoreInput, jsonFile);

    await waitFor(() => {
      expect(screen.getByText(/Restore Preview \(v1\.0\)/i)).toBeInTheDocument();
    });
  });
});
