import { type InterviewItem, InterviewOutcome } from '@jobtrack/shared';
import { Calendar, Clock, ExternalLink, Pencil, Trash2, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/date-utils';

interface InterviewCardProps {
  interview: InterviewItem;
  timeZone?: string;
  onEdit?: (interview: InterviewItem) => void;
  onDelete?: (interview: InterviewItem) => void;
}

const OUTCOME_BADGE_CLASS: Record<InterviewOutcome, string> = {
  [InterviewOutcome.UPCOMING]: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300',
  [InterviewOutcome.PENDING]:
    'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  [InterviewOutcome.PASSED]:
    'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  [InterviewOutcome.FAILED]: 'border-destructive/40 bg-destructive/10 text-destructive-text',
  [InterviewOutcome.CANCELLED]: 'border-border bg-muted text-muted-foreground',
  [InterviewOutcome.RESCHEDULED]:
    'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
};

export function InterviewCard({ interview, timeZone, onEdit, onDelete }: InterviewCardProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold">{interview.roundName}</h3>
              <Badge variant="outline" className={OUTCOME_BADGE_CLASS[interview.outcome]}>
                {interview.outcome}
              </Badge>
              <Badge variant="secondary">{interview.interviewType.replace(/_/g, ' ')}</Badge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              <Link
                to={`/applications/${interview.applicationId}`}
                className="font-medium text-primary hover:underline"
              >
                {interview.companyName} — {interview.jobTitle}
              </Link>
            </p>
          </div>
          <div className="flex items-center gap-1">
            {onEdit && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Edit ${interview.roundName}`}
                onClick={() => onEdit(interview)}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Delete ${interview.roundName}`}
                onClick={() => onDelete(interview)}
              >
                <Trash2 className="h-3.5 w-3.5 text-destructive-text" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            {formatDateTime(interview.scheduledAt, timeZone ?? interview.timezone)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {interview.durationMinutes} min ({interview.timezone})
          </span>
          {interview.interviewerName && (
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              {interview.interviewerName}
            </span>
          )}
          {interview.meetingUrl && (
            <a
              href={interview.meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              Join link <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>

        {(interview.preparationNotes || interview.feedback) && (
          <div className="mt-3 space-y-1 border-t pt-2.5 text-xs text-muted-foreground">
            {interview.preparationNotes && (
              <p className="line-clamp-2">
                <span className="font-medium text-foreground">Prep:</span>{' '}
                {interview.preparationNotes}
              </p>
            )}
            {interview.feedback && (
              <p className="line-clamp-2">
                <span className="font-medium text-foreground">Feedback:</span> {interview.feedback}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
