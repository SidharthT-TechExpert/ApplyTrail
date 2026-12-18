import { type DashboardDatePreset, type DashboardFilterParams, WorkMode } from '@jobtrack/shared';
import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useApplicationStatuses, useJobSources } from '@/hooks/use-applications';

const PRESET_OPTIONS: { value: DashboardDatePreset; label: string }[] = [
  { value: 'all', label: 'All Time' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'previous_month', label: 'Previous month' },
  { value: 'custom', label: 'Custom range' },
];

export function AnalyticsFilterBar({
  filters,
  onChange,
}: {
  filters: DashboardFilterParams;
  onChange: (next: DashboardFilterParams) => void;
}) {
  const { data: statusesRaw } = useApplicationStatuses();
  const { data: sourcesRaw } = useJobSources();
  const statuses = Array.isArray(statusesRaw) ? statusesRaw : [];
  const sources = Array.isArray(sourcesRaw) ? sourcesRaw : [];

  const [locationDraft, setLocationDraft] = useState(filters.location ?? '');

  useEffect(() => {
    setLocationDraft(filters.location ?? '');
  }, [filters.location]);

  useEffect(() => {
    const normalized = locationDraft.trim() || undefined;
    if (normalized === (filters.location || undefined)) {
      return;
    }
    const timer = window.setTimeout(() => {
      onChange({ ...filters, location: normalized });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [locationDraft, filters, onChange]);

  const selectClass =
    'h-8 w-full sm:w-auto max-w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3 p-3">
        <div className="min-w-0 max-w-full flex-1 sm:flex-none">
          <label
            className="mb-1 block text-[11px] font-medium text-muted-foreground"
            htmlFor="df-preset"
          >
            Date Range
          </label>
          <select
            id="df-preset"
            value={filters.preset ?? 'all'}
            onChange={(e) =>
              onChange({
                ...filters,
                preset: e.target.value as DashboardDatePreset,
                ...(e.target.value !== 'custom' ? { from: undefined, to: undefined } : {}),
              })
            }
            className={selectClass}
          >
            {PRESET_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {filters.preset === 'custom' && (
          <>
            <div className="min-w-0 max-w-full">
              <label
                className="mb-1 block text-[11px] font-medium text-muted-foreground"
                htmlFor="df-from"
              >
                From
              </label>
              <Input
                id="df-from"
                type="date"
                className="h-8 w-full text-xs sm:w-36"
                value={filters.from ?? ''}
                onChange={(e) => onChange({ ...filters, from: e.target.value || undefined })}
              />
            </div>
            <div className="min-w-0 max-w-full">
              <label
                className="mb-1 block text-[11px] font-medium text-muted-foreground"
                htmlFor="df-to"
              >
                To
              </label>
              <Input
                id="df-to"
                type="date"
                className="h-8 w-full text-xs sm:w-36"
                value={filters.to ?? ''}
                onChange={(e) => onChange({ ...filters, to: e.target.value || undefined })}
              />
            </div>
          </>
        )}

        <div className="min-w-0 max-w-full flex-1 sm:flex-none">
          <label
            className="mb-1 block text-[11px] font-medium text-muted-foreground"
            htmlFor="df-status"
          >
            Status
          </label>
          <select
            id="df-status"
            value={filters.statusId ?? ''}
            onChange={(e) => onChange({ ...filters, statusId: e.target.value || undefined })}
            className={selectClass}
          >
            <option value="">All Statuses</option>
            {statuses.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 max-w-full flex-1 sm:flex-none">
          <label
            className="mb-1 block text-[11px] font-medium text-muted-foreground"
            htmlFor="df-source"
          >
            Job Source
          </label>
          <select
            id="df-source"
            value={filters.jobSourceId ?? ''}
            onChange={(e) => onChange({ ...filters, jobSourceId: e.target.value || undefined })}
            className={selectClass}
          >
            <option value="">All Sources</option>
            {sources.map((src) => (
              <option key={src.id} value={src.id}>
                {src.name}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 max-w-full flex-1 sm:flex-none">
          <label
            className="mb-1 block text-[11px] font-medium text-muted-foreground"
            htmlFor="df-mode"
          >
            Work Mode
          </label>
          <select
            id="df-mode"
            value={filters.workMode ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                workMode: (e.target.value as WorkMode) || undefined,
              })
            }
            className={selectClass}
          >
            <option value="">All Modes</option>
            {Object.values(WorkMode).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0 max-w-full flex-1 sm:flex-none">
          <label
            className="mb-1 block text-[11px] font-medium text-muted-foreground"
            htmlFor="df-loc"
          >
            Location
          </label>
          <Input
            id="df-loc"
            placeholder="Filter location..."
            maxLength={120}
            className="h-8 w-full text-xs sm:w-36"
            value={locationDraft}
            onChange={(e) => setLocationDraft(e.target.value)}
          />
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setLocationDraft('');
            onChange({ preset: 'all' });
          }}
        >
          <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </Button>
      </CardContent>
    </Card>
  );
}
