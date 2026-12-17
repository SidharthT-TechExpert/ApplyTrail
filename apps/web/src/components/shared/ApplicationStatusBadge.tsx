import type { ApplicationStatusSummary } from '@jobtrack/shared';

interface ApplicationStatusBadgeProps {
  status: Pick<ApplicationStatusSummary, 'name' | 'color'>;
}

export function ApplicationStatusBadge({ status }: ApplicationStatusBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border bg-card px-2 py-0.5 text-xs font-medium text-foreground">
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: status.color }}
        aria-hidden="true"
      />
      <span>{status.name}</span>
    </span>
  );
}
