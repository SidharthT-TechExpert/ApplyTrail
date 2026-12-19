import type { ApplicationListItem } from '@jobtrack/shared';
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  type PaginationState,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from '@tanstack/react-table';
import { ArrowUpDown, Kanban, Plus, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApplicationStatusBadge } from '@/components/shared/ApplicationStatusBadge';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { SearchInput } from '@/components/shared/SearchInput';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/hooks/use-auth';
import {
  useApplicationMutations,
  useApplicationsList,
  useApplicationStatuses,
  useJobSources,
  useSavedViews,
} from '@/hooks/use-applications';
import { useIsMobile } from '@/hooks/use-media-query';
import { ApiClientError } from '@/lib/api-client';
import { formatDateOnly, formatDaysInStatus, formatRelativeTime } from '@/lib/date-utils';
import { ApplicationFormModal } from './ApplicationFormModal';
import { StatusUpdateDialog } from './StatusUpdateDialog';

export function ApplicationsPage() {
  const { user } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  const [search, setSearch] = useState(urlQuery);
  const [statusId, setStatusId] = useState(searchParams.get('statusId') ?? '');
  const [jobSourceId, setJobSourceId] = useState(searchParams.get('jobSourceId') ?? '');
  const [archiveState, setArchiveState] = useState<'active' | 'archived' | 'trashed'>('active');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'updatedAt', desc: true }]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 20 });
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [showColumnMenu, setShowColumnMenu] = useState(false);
  const [saveViewOpen, setSaveViewOpen] = useState(false);
  const [viewName, setViewName] = useState('');
  const [viewError, setViewError] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [statusDialogApp, setStatusDialogApp] = useState<ApplicationListItem | null>(null);

  useEffect(() => {
    setSearch(urlQuery);
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  }, [urlQuery]);

  const { data: statusesRaw } = useApplicationStatuses();
  const { data: sourcesRaw } = useJobSources();
  const { data: savedViewsRaw } = useSavedViews();
  const statuses = Array.isArray(statusesRaw) ? statusesRaw : [];
  const sources = Array.isArray(sourcesRaw) ? sourcesRaw : [];
  const savedViews = Array.isArray(savedViewsRaw) ? savedViewsRaw : [];
  const { saveView, deleteView } = useApplicationMutations();

  const activeSort = sorting[0] ?? { id: 'updatedAt', desc: true };

  const listQuery = useApplicationsList({
    q: search.trim() || undefined,
    statusId: statusId || undefined,
    jobSourceId: jobSourceId || undefined,
    archiveState,
    sortBy: activeSort.id,
    sortOrder: activeSort.desc ? 'desc' : 'asc',
    page: pagination.pageIndex + 1,
    limit: pagination.pageSize,
  });

  const columns = useMemo<ColumnDef<ApplicationListItem>[]>(
    () => [
      {
        id: 'company',
        header: 'Company',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-2.5">
            <CompanyAvatar name={row.original.company.name} />
            <span className="font-medium text-foreground">{row.original.company.name}</span>
          </div>
        ),
      },
      {
        id: 'jobTitle',
        accessorKey: 'jobTitle',
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Job title</span>
            <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
          </button>
        ),
        cell: ({ row }) => (
          <Link
            to={`/applications/${row.original.id}`}
            className="rounded-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {row.original.jobTitle}
          </Link>
        ),
      },
      {
        id: 'location',
        header: 'Location',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.location ?? '—'}</span>
        ),
      },
      {
        id: 'source',
        header: 'Source',
        enableSorting: false,
        cell: ({ row }) => (
          <span className="text-muted-foreground">{row.original.jobSource?.name ?? '—'}</span>
        ),
      },
      {
        id: 'appliedAt',
        accessorKey: 'appliedAt',
        header: ({ column }) => (
          <button
            type="button"
            onClick={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>Applied</span>
            <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
          </button>
        ),
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {formatDateOnly(row.original.appliedAt, user?.timezone)}
          </span>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => setStatusDialogApp(row.original)}
            className="rounded-md text-left hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Click to update status"
          >
            <ApplicationStatusBadge status={row.original.currentStatus} />
          </button>
        ),
      },
      {
        id: 'statusChangedAt',
        accessorKey: 'statusChangedAt',
        header: 'In status',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatDaysInStatus(row.original.statusChangedAt)}
          </span>
        ),
      },
      {
        id: 'updatedAt',
        accessorKey: 'updatedAt',
        header: 'Last updated',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(row.original.updatedAt)}
          </span>
        ),
      },
      {
        id: 'priority',
        accessorKey: 'priority',
        header: 'Priority',
        cell: ({ row }) => <Badge variant="outline">{row.original.priority}</Badge>,
      },
      {
        id: 'actions',
        header: 'Actions',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setStatusDialogApp(row.original)}
            >
              Status
            </Button>
            <Link
              to={`/applications/${row.original.id}`}
              className="inline-flex h-8 items-center rounded-md border px-3 text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View
            </Link>
          </div>
        ),
      },
    ],
    [user?.timezone],
  );

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta;

  const table = useReactTable({
    data: items,
    columns,
    manualSorting: true,
    manualPagination: true,
    pageCount: meta?.totalPages ?? 1,
    state: { columnVisibility, sorting, pagination },
    onColumnVisibilityChange: setColumnVisibility,
    onSortingChange: (updater) => {
      setSorting((prev) => (typeof updater === 'function' ? updater(prev) : updater));
      setPagination((prev) => ({ ...prev, pageIndex: 0 }));
    },
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
  });

  const handleSaveViewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewName.trim()) {
      setViewError('Enter a name for this saved view.');
      return;
    }
    setViewError(null);
    try {
      await saveView.mutateAsync({
        name: viewName.trim(),
        filters: { q: search, statusId, jobSourceId },
      });
      setViewName('');
      setSaveViewOpen(false);
    } catch (err) {
      setViewError(err instanceof ApiClientError ? err.message : 'Unable to save view.');
    }
  };

  const handleDeleteView = async (id: string) => {
    setViewError(null);
    try {
      await deleteView.mutateAsync(id);
    } catch (err) {
      setViewError(err instanceof ApiClientError ? err.message : 'Unable to delete view.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Job Applications</h2>
          <p className="text-sm text-muted-foreground">
            Track submitted applications, saved opportunities, and status transitions.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <Link
            to="/kanban"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <Kanban className="h-4 w-4" aria-hidden="true" />
            <span>Kanban</span>
          </Link>
          <Button type="button" onClick={() => setAddModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Application</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['active', 'archived', 'trashed'] as const).map((tab) => (
          <Button
            key={tab}
            type="button"
            size="sm"
            variant={archiveState === tab ? 'default' : 'outline'}
            onClick={() => {
              setArchiveState(tab);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
          >
            {tab === 'active' ? 'Active' : tab === 'archived' ? 'Archived' : 'Trash'}
          </Button>
        ))}

        {savedViews.map((view) => (
          <div key={view.id} className="inline-flex items-center rounded-md border bg-secondary">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 rounded-r-none px-2.5"
              onClick={() => {
                setSearch(view.filters.q ?? '');
                setStatusId(view.filters.statusId ?? '');
                setJobSourceId(view.filters.jobSourceId ?? '');
                setPagination((prev) => ({ ...prev, pageIndex: 0 }));
              }}
            >
              {view.name}
            </Button>
            <button
              type="button"
              aria-label={`Delete saved view ${view.name}`}
              onClick={() => void handleDeleteView(view.id)}
              className="px-1.5 py-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      {viewError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
        >
          {viewError}
        </div>
      )}

      <Card className="p-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <SearchInput
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
              setSearchParams((prev) => {
                if (val) prev.set('q', val);
                else prev.delete('q');
                return prev;
              });
            }}
          />

          <Select
            aria-label="Filter by status"
            value={statusId}
            onChange={(e) => {
              setStatusId(e.target.value);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
          >
            <option value="">All statuses</option>
            {statuses.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </Select>

          <Select
            aria-label="Filter by job source"
            value={jobSourceId}
            onChange={(e) => {
              setJobSourceId(e.target.value);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
          >
            <option value="">All sources</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </Select>

          <div className="flex items-center gap-2">
            <Select
              aria-label="Sort applications"
              wrapperClassName="flex-1"
              value={`${activeSort.id}:${activeSort.desc ? 'desc' : 'asc'}`}
              onChange={(e) => {
                const [by, order] = e.target.value.split(':');
                setSorting([{ id: by ?? 'updatedAt', desc: order !== 'asc' }]);
                setPagination((prev) => ({ ...prev, pageIndex: 0 }));
              }}
            >
              <option value="updatedAt:desc">Recently updated</option>
              <option value="appliedAt:desc">Newest applied</option>
              <option value="statusChangedAt:desc">Recent status change</option>
              <option value="priority:desc">Highest priority</option>
            </Select>

            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Toggle column visibility"
              aria-expanded={showColumnMenu}
              onClick={() => setShowColumnMenu((prev) => !prev)}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {showColumnMenu && (
          <div className="mt-3 space-y-3 border-t pt-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-3">
                {table
                  .getAllLeafColumns()
                  .filter((col) => col.id !== 'actions')
                  .map((col) => (
                    <label key={col.id} className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                      />
                      <span>
                        {typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id}
                      </span>
                    </label>
                  ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSaveViewOpen((prev) => !prev)}
              >
                Save Current View
              </Button>
            </div>

            {saveViewOpen && (
              <form onSubmit={(e) => void handleSaveViewSubmit(e)} className="flex flex-wrap gap-2">
                <Input
                  value={viewName}
                  onChange={(e) => setViewName(e.target.value)}
                  placeholder="View name (e.g., Remote Backend)"
                  aria-label="Saved view name"
                  className="h-8 max-w-xs text-xs"
                />
                <Button type="submit" size="sm" disabled={saveView.isPending}>
                  {saveView.isPending ? 'Saving...' : 'Save'}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSaveViewOpen(false)}
                >
                  Cancel
                </Button>
              </form>
            )}
          </div>
        )}
      </Card>

      {listQuery.isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : listQuery.isError ? (
        <ErrorState
          message="Failed to load applications."
          onRetry={() => void listQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="No applications match this view"
          description="Add a job application manually or paste a public job URL to start tracking."
          action={
            <Button type="button" onClick={() => setAddModalOpen(true)}>
              Add First Application
            </Button>
          }
        />
      ) : isMobile ? (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id} className="space-y-3 p-3.5">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <CompanyAvatar name={item.company.name} className="h-9 w-9 shrink-0" />
                  <div className="min-w-0">
                    <Link
                      to={`/applications/${item.id}`}
                      className="block truncate text-sm font-semibold text-primary hover:underline"
                    >
                      {item.jobTitle}
                    </Link>
                    <p className="truncate text-xs font-medium text-foreground">
                      {item.company.name}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="shrink-0">
                  {item.priority}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <button
                  type="button"
                  onClick={() => setStatusDialogApp(item)}
                  className="rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ApplicationStatusBadge status={item.currentStatus} />
                </button>
                {item.location && <span>· {item.location}</span>}
                {item.jobSource?.name && <span>· {item.jobSource.name}</span>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs text-muted-foreground">
                <span>
                  Applied {formatDateOnly(item.appliedAt, user?.timezone)} ·{' '}
                  {formatRelativeTime(item.updatedAt)}
                </span>
                <div className="grid w-full grid-cols-2 gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setStatusDialogApp(item)}
                  >
                    Status
                  </Button>
                  <Link
                    to={`/applications/${item.id}`}
                    className="inline-flex h-9 items-center justify-center rounded-lg border px-3 text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    View
                  </Link>
                </div>
              </div>
            </Card>
          ))}

          {meta && (
            <div className="flex flex-col gap-2.5 rounded-xl border bg-card p-3 text-xs text-muted-foreground">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs font-medium text-muted-foreground">
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th key={header.id} className="whitespace-nowrap px-4 py-3">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody className="divide-y">
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="whitespace-nowrap px-4 py-3">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-xs text-muted-foreground">
              <span>
                Page {meta.page} of {meta.totalPages} ({meta.total} total)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!table.getCanPreviousPage()}
                  onClick={() => table.previousPage()}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!table.getCanNextPage()}
                  onClick={() => table.nextPage()}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      <ApplicationFormModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />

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
