import { type ReminderItem, ReminderStatus } from '@jobtrack/shared';
import { Bell, CheckCircle2, Clock, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/date-utils';

interface ReminderCardProps {
  reminder: ReminderItem;
  timeZone?: string;
  onComplete?: (id: string) => void;
  onSnooze?: (reminder: ReminderItem) => void;
  onDelete?: (reminder: ReminderItem) => void;
  isBusy?: boolean;
}

export function ReminderCard({
  reminder,
  timeZone,
  onComplete,
  onSnooze,
  onDelete,
  isBusy = false,
}: ReminderCardProps) {
  const isActionable =
    reminder.status === ReminderStatus.PENDING || reminder.status === ReminderStatus.SNOOZED;
  const isOverdue = isActionable && new Date(reminder.dueAt).getTime() < Date.now();

  const statusBadgeClass = isOverdue
    ? 'border-destructive/40 bg-destructive/10 text-destructive-text'
    : reminder.status === ReminderStatus.COMPLETED
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
      : reminder.status === ReminderStatus.SNOOZED
        ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300';

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Bell className="h-4 w-4 text-primary" aria-hidden="true" />
              <h3 className="text-sm font-semibold">{reminder.title}</h3>
              <Badge variant="outline" className={statusBadgeClass}>
                {isOverdue ? 'OVERDUE' : reminder.status}
              </Badge>
              <Badge variant="secondary">{reminder.type.replace(/_/g, ' ')}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              <Link
                to={`/applications/${reminder.applicationId}`}
                className="font-medium text-primary hover:underline"
              >
                {reminder.companyName} — {reminder.jobTitle}
              </Link>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {isActionable && onComplete && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isBusy}
                onClick={() => onComplete(reminder.id)}
              >
                <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Complete
              </Button>
            )}
            {isActionable && onSnooze && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => onSnooze(reminder)}
              >
                <Clock className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Snooze +24h
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isBusy}
                aria-label={`Delete ${reminder.title}`}
                onClick={() => onDelete(reminder)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive-text" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span>Due: {formatDateTime(reminder.dueAt, timeZone)}</span>
          {reminder.completedAt && (
            <span>Completed: {formatDateTime(reminder.completedAt, timeZone)}</span>
          )}
        </div>

        {reminder.message && (
          <p className="mt-2 text-xs text-muted-foreground">{reminder.message}</p>
        )}
      </CardContent>
    </Card>
  );
}
