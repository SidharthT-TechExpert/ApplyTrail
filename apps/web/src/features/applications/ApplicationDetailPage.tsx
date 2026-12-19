import { Archive, ArrowLeft, Edit, ExternalLink, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApplicationStatusBadge } from '@/components/shared/ApplicationStatusBadge';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { InterviewCard } from '@/components/shared/InterviewCard';
import { ReminderCard } from '@/components/shared/ReminderCard';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { StatusTimeline } from '@/components/shared/StatusTimeline';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InterviewFormModal } from '@/features/interviews/InterviewFormModal';
import { useAuth } from '@/hooks/use-auth';
import { useApplicationDetail, useApplicationMutations } from '@/hooks/use-applications';
import {
  useCompleteReminderMutation,
  useInterviewsQuery,
  useRemindersQuery,
  useSnoozeReminderMutation,
} from '@/hooks/use-engagement';
import { ApiClientError } from '@/lib/api-client';
import {
  formatDateOnly,
  formatDateTime,
  formatDaysInStatus,
  formatRelativeTime,
} from '@/lib/date-utils';
import { ApplicationFormModal } from './ApplicationFormModal';
import { StatusUpdateDialog } from './StatusUpdateDialog';

type DetailTab = 'overview' | 'timeline' | 'interviews' | 'reminders' | 'notes';

export function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const detailQuery = useApplicationDetail(id);
  const { archive, restore, trash, remove } = useApplicationMutations();

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [interviewOpen, setInterviewOpen] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const interviewsQuery = useInterviewsQuery(id ? { applicationId: id } : {}, {
    enabled: Boolean(id),
  });
  const remindersQuery = useRemindersQuery(id ? { applicationId: id } : {}, {
    enabled: Boolean(id),
  });
  const completeReminder = useCompleteReminderMutation();
  const snoozeReminder = useSnoozeReminderMutation();

  if (detailQuery.isLoading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        message="Unable to load application details."
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const app = detailQuery.data;
  const tz = user?.timezone;
  const actionPending =
    archive.isPending || restore.isPending || trash.isPending || remove.isPending;

  const runAction = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to perform action.');
    }
  };

  const handleRestoreConfirm = async () => {
    await runAction(async () => {
      await restore.mutateAsync(app.id);
      setRestoreConfirmOpen(false);
    });
  };

  const handlePermanentDelete = async () => {
    await runAction(async () => {
      await remove.mutateAsync(app.id);
      setDeleteConfirmOpen(false);
      navigate('/applications', { replace: true });
    });
  };

  return (
    <div className="space-y-4">
      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
        >
          {actionError}
        </div>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <CompanyAvatar name={app.company.name} className="h-11 w-11 text-sm" />
          <div>
            <Link
              to="/applications"
              className="mb-1 inline-flex items-center gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Applications</span>
            </Link>
            <h2 className="text-xl font-semibold tracking-tight">{app.jobTitle}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{app.company.name}</span>
              {app.location && <span>• {app.location}</span>}
              <ApplicationStatusBadge status={app.currentStatus} />
              <Badge variant="outline">{app.priority}</Badge>
              <span className="text-xs">({formatDaysInStatus(app.statusChangedAt)} in status)</span>
            </div>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <Button type="button" variant="outline" size="sm" onClick={() => setStatusOpen(true)}>
            Update Status
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditOpen(true)}>
            <Edit className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Edit</span>
          </Button>
          {app.archivedAt || app.deletedAt ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionPending}
              onClick={() => setRestoreConfirmOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{restore.isPending ? 'Restoring...' : 'Restore'}</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionPending}
              onClick={() => void runAction(() => archive.mutateAsync(app.id))}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{archive.isPending ? 'Archiving...' : 'Archive'}</span>
            </Button>
          )}
          {!app.deletedAt ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionPending}
              onClick={() => void runAction(() => trash.mutateAsync(app.id))}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{trash.isPending ? 'Moving...' : 'Trash'}</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={actionPending}
              onClick={() => setDeleteConfirmOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete Permanently</span>
            </Button>
          )}
        </div>
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto border-b px-1 pb-2">
        {(
          [
            ['overview', 'Overview'],
            ['timeline', `Status Timeline (${app.statusHistory.length})`],
            ['interviews', 'Interviews'],
            ['reminders', 'Reminders'],
            ['notes', 'Notes'],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            size="sm"
            className="shrink-0"
            variant={activeTab === key ? 'default' : 'ghost'}
            onClick={() => setActiveTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Role & Company Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Company</span>
                <span className="font-medium">{app.company.name}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Source</span>
                <span>{app.jobSource?.name ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Work Mode</span>
                <span>{app.workMode ?? '—'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-muted-foreground">Employment Type</span>
                <span>{app.employmentType ?? '—'}</span>
              </div>
              {app.jobUrl && (
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Job URL</span>
                  <a
                    href={app.jobUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center gap-1 rounded-sm text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>Open posting</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Timestamps</CardTitle>
              <CardDescription>
                Application submission, status transition, and edits are tracked separately.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-2">
                <span className="text-xs text-muted-foreground sm:text-sm">Applied Date</span>
                <span>{formatDateOnly(app.appliedAt, tz)}</span>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-2">
                <span className="text-xs text-muted-foreground sm:text-sm">
                  Last Status Changed
                </span>
                <span className="sm:text-right">
                  {formatDateTime(app.statusChangedAt, tz)} (
                  {formatRelativeTime(app.statusChangedAt)})
                </span>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-2">
                <span className="text-xs text-muted-foreground sm:text-sm">Last Updated</span>
                <span className="sm:text-right">
                  {formatDateTime(app.updatedAt, tz)} ({formatRelativeTime(app.updatedAt)})
                </span>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-2">
                <span className="text-xs text-muted-foreground sm:text-sm">Created</span>
                <span>{formatDateTime(app.createdAt, tz)}</span>
              </div>
            </CardContent>
          </Card>

          {app.jobDescription && (
            <Card className="md:col-span-2">
              <CardHeader>
                <CardTitle>Job Description</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                  {app.jobDescription}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {activeTab === 'timeline' && (
        <Card>
          <CardHeader>
            <CardTitle>Permanent Status History</CardTitle>
            <CardDescription>
              Every status transition is permanently recorded with actor and timestamp.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StatusTimeline items={app.statusHistory} timezone={tz} />
          </CardContent>
        </Card>
      )}

      {activeTab === 'interviews' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Interviews ({interviewsQuery.data?.length ?? 0})</CardTitle>
              <CardDescription>
                Multiple rounds and prep notes associated with this application.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" size="sm" onClick={() => setInterviewOpen(true)}>
                <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                Add Interview
              </Button>
              <Link
                to={`/interviews?applicationId=${app.id}`}
                className="rounded-sm text-xs font-medium text-primary hover:underline"
              >
                Full view
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {interviewsQuery.isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : interviewsQuery.isError ? (
              <ErrorState
                message="Unable to load interviews for this application."
                onRetry={() => {
                  void interviewsQuery.refetch();
                }}
              />
            ) : (interviewsQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No interview rounds scheduled yet for this application.
              </p>
            ) : (
              (interviewsQuery.data ?? []).map((interview) => (
                <InterviewCard key={interview.id} interview={interview} timeZone={tz} />
              ))
            )}
          </CardContent>
        </Card>
      )}

      {activeTab === 'reminders' && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Follow-up Reminders ({remindersQuery.data?.length ?? 0})</CardTitle>
              <CardDescription>
                Follow-ups and automated interview reminders linked to this application.
              </CardDescription>
            </div>
            <Link
              to={`/reminders?applicationId=${app.id}`}
              className="rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Manage in Follow-ups
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {remindersQuery.isLoading ? (
              <LoadingSkeleton rows={2} />
            ) : remindersQuery.isError ? (
              <ErrorState
                message="Unable to load reminders for this application."
                onRetry={() => {
                  void remindersQuery.refetch();
                }}
              />
            ) : (remindersQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No reminders configured for this application yet.
              </p>
            ) : (
              (remindersQuery.data ?? []).map((rem) => (
                <ReminderCard
                  key={rem.id}
                  reminder={rem}
                  timeZone={tz}
                  isBusy={completeReminder.isPending || snoozeReminder.isPending}
                  onComplete={(remId) => {
                    void completeReminder.mutateAsync(remId).catch((err) => {
                      setActionError(
                        err instanceof ApiClientError
                          ? err.message
                          : 'Unable to complete reminder.',
                      );
                    });
                  }}
                  onSnooze={(item) => {
                    const nextDue = new Date(
                      Math.max(Date.now(), new Date(item.dueAt).getTime()) + 24 * 3_600_000,
                    ).toISOString();
                    void snoozeReminder
                      .mutateAsync({ id: item.id, payload: { dueAt: nextDue } })
                      .catch((err) => {
                        setActionError(
                          err instanceof ApiClientError
                            ? err.message
                            : 'Unable to snooze reminder.',
                        );
                      });
                  }}
                />
              ))
            )}
          </CardContent>
        </Card>
      )}

      {interviewOpen && (
        <InterviewFormModal
          open={interviewOpen}
          defaultApplicationId={app.id}
          onClose={() => setInterviewOpen(false)}
        />
      )}

      {activeTab === 'notes' && (
        <Card>
          <CardHeader>
            <CardTitle>Personal Application Notes</CardTitle>
            <CardDescription>
              Editing notes updates Last Updated without changing Status Changed.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap text-sm">
              {app.notes || 'No personal notes recorded yet.'}
            </p>
          </CardContent>
        </Card>
      )}

      <ApplicationFormModal
        open={editOpen}
        initialApplication={app}
        onClose={() => setEditOpen(false)}
      />

      <StatusUpdateDialog
        open={statusOpen}
        applicationId={app.id}
        currentStatusId={app.currentStatus.id}
        applicationTitle={`${app.company.name} — ${app.jobTitle}`}
        onClose={() => setStatusOpen(false)}
      />

      <ConfirmDialog
        open={restoreConfirmOpen}
        title="Restore application?"
        description="This returns the application to your active tracking workspace."
        confirmLabel="Restore"
        isLoading={restore.isPending}
        onConfirm={() => void handleRestoreConfirm()}
        onCancel={() => setRestoreConfirmOpen(false)}
      />

      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Permanently delete application?"
        description="This permanently removes the application, status timeline, interviews, and reminders. This action cannot be undone."
        confirmLabel="Delete Permanently"
        destructive
        isLoading={remove.isPending}
        onConfirm={() => void handlePermanentDelete()}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
