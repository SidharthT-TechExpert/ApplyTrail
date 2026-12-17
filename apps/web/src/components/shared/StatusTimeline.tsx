import type { StatusHistoryItem } from '@jobtrack/shared';
import { ArrowRight } from 'lucide-react';
import { ApplicationStatusBadge } from '@/components/shared/ApplicationStatusBadge';
import { formatDateTime, formatRelativeTime } from '@/lib/date-utils';

interface StatusTimelineProps {
  items: StatusHistoryItem[];
  timezone?: string;
}

export function StatusTimeline({ items, timezone }: StatusTimelineProps) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">No status transitions recorded yet.</p>;
  }

  return (
    <ol className="space-y-4">
      {items.map((item) => (
        <li key={item.id} className="relative border-l-2 border-border pl-4">
          <span
            className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full"
            style={{ backgroundColor: item.newStatus.color }}
            aria-hidden="true"
          />
          <div className="flex flex-wrap items-center gap-2">
            {item.previousStatus && (
              <>
                <ApplicationStatusBadge status={item.previousStatus} />
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </>
            )}
            <ApplicationStatusBadge status={item.newStatus} />
            <span className="text-xs text-muted-foreground">
              {formatDateTime(item.changedAt, timezone)} ({formatRelativeTime(item.changedAt)})
            </span>
          </div>
          {item.notes && <p className="mt-1 text-sm text-foreground">{item.notes}</p>}
        </li>
      ))}
    </ol>
  );
}
