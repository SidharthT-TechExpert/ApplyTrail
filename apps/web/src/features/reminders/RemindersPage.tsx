import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_TIMEZONE,
  type ReminderItem,
  ReminderStatus,
  ReminderType,
} from '@jobtrack/shared';
import { Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ReminderCard } from '@/components/shared/ReminderCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useApplicationsList } from '@/hooks/use-applications';
import { useAuth } from '@/hooks/use-auth';
import {
  useCompleteReminderMutation,
  useCreateReminderMutation,
  useDeleteReminderMutation,
  useRemindersQuery,
  useSnoozeReminderMutation,
} from '@/hooks/use-engagement';
import { ApiClientError } from '@/lib/api-client';
import { dateTimeLocalToIso, formatDateTimeLocalInput } from '@/lib/date-utils';
import { type ReminderFormValues, reminderFormSchema } from '@/schemas/engagement.schema';

export function RemindersPage() {
  const { user } = useAuth();
  const userTimeZone = user?.timezone ?? DEFAULT_TIMEZONE;
  const [searchParams] = useSearchParams();
  const applicationFilter = searchParams.get('applicationId') ?? undefined;

  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [modalOpen, setModalOpen] = useState(false);
  const [deletingReminder, setDeletingReminder] = useState<ReminderItem | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    data: reminders = [],
    isLoading,
    error,
    refetch,
  } = useRemindersQuery({
    applicationId: applicationFilter,
  });
  const { data: appsData } = useApplicationsList({ archiveState: 'active', limit: 100 });
  const applications = appsData?.items ?? [];

  const createMutation = useCreateReminderMutation();
  const completeMutation = useCompleteReminderMutation();
  const snoozeMutation = useSnoozeReminderMutation();
  const deleteMutation = useDeleteReminderMutation();

  const defaultDue = formatDateTimeLocalInput(
    new Date(Date.now() + 24 * 3_600_000).toISOString(),
    userTimeZone,
  );

  const form = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderFormSchema),
    defaultValues: {
      applicationId: applicationFilter ?? '',
      type: ReminderType.FOLLOW_UP,
      title: '',
      message: '',
      dueAt: defaultDue,
    },
  });

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const { activeList, historyList } = useMemo(() => {
    const active: ReminderItem[] = [];
    const history: ReminderItem[] = [];
    for (const r of reminders) {
      if (r.status === ReminderStatus.PENDING || r.status === ReminderStatus.SNOOZED) {
        active.push(r);
      } else {
        history.push(r);
      }
    }
    return { activeList: active, historyList: history };
  }, [reminders]);

  const onCreateSubmit = async (values: ReminderFormValues) => {
    setServerError(null);
    try {
      await createMutation.mutateAsync({
        applicationId: values.applicationId,
        type: values.type,
        title: values.title,
        message: values.message || undefined,
        dueAt: dateTimeLocalToIso(values.dueAt, userTimeZone),
      });
      form.reset({
        applicationId: applicationFilter ?? '',
        type: ReminderType.FOLLOW_UP,
        title: '',
        message: '',
        dueAt: formatDateTimeLocalInput(
          new Date(Date.now() + 24 * 3_600_000).toISOString(),
          userTimeZone,
        ),
      });
      setModalOpen(false);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to create reminder.');
    }
  };

  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (error) {
    return (
      <ErrorState
        message="Unable to load follow-up reminders."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  const displayed = tab === 'active' ? activeList : historyList;
  const isActionBusy =
    completeMutation.isPending || snoozeMutation.isPending || deleteMutation.isPending;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Follow-ups & Reminders</h1>
          <p className="text-sm text-muted-foreground">
            Manage follow-up check-ins, no-response alerts, and custom reminders.
          </p>
        </div>

        <Button type="button" size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          New Reminder
        </Button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text"
        >
          {actionError}
        </div>
      )}

      <div className="inline-flex max-w-full flex-wrap rounded-md border bg-muted p-0.5">
        <Button
          type="button"
          size="sm"
          variant={tab === 'active' ? 'default' : 'ghost'}
          onClick={() => setTab('active')}
        >
          Pending / Snoozed ({activeList.length})
        </Button>
        <Button
          type="button"
          size="sm"
          variant={tab === 'history' ? 'default' : 'ghost'}
          onClick={() => setTab('history')}
        >
          Completed / Cancelled ({historyList.length})
        </Button>
      </div>

      {displayed.length === 0 ? (
        <EmptyState
          title={tab === 'active' ? 'No active follow-ups due' : 'No completed reminders yet'}
          description={
            tab === 'active'
              ? 'Create a follow-up reminder so no application slips through the cracks.'
              : 'Completed and cancelled reminders will appear here.'
          }
          action={
            tab === 'active' ? (
              <Button type="button" onClick={() => setModalOpen(true)}>
                Create Follow-up Reminder
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {displayed.map((rem) => (
            <ReminderCard
              key={rem.id}
              reminder={rem}
              timeZone={userTimeZone}
              isBusy={isActionBusy}
              onComplete={(id) => {
                setActionError(null);
                void completeMutation.mutateAsync(id).catch((err) => {
                  setActionError(
                    err instanceof ApiClientError ? err.message : 'Unable to complete reminder.',
                  );
                });
              }}
              onSnooze={(item) => {
                setActionError(null);
                const nextDue = new Date(
                  Math.max(Date.now(), new Date(item.dueAt).getTime()) + 24 * 3_600_000,
                ).toISOString();
                void snoozeMutation
                  .mutateAsync({ id: item.id, payload: { dueAt: nextDue } })
                  .catch((err) => {
                    setActionError(
                      err instanceof ApiClientError ? err.message : 'Unable to snooze reminder.',
                    );
                  });
              }}
              onDelete={setDeletingReminder}
            />
          ))}
        </div>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reminder-modal-title"
        >
          <Card className="max-h-[90vh] w-full max-w-lg overflow-y-auto shadow-lg">
            <CardHeader className="flex flex-row items-start justify-between border-b">
              <div>
                <CardTitle id="reminder-modal-title">Create Follow-up Reminder</CardTitle>
                <CardDescription>
                  Scheduled via Redis + BullMQ and backed by PostgreSQL.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent className="p-5">
              <form onSubmit={form.handleSubmit(onCreateSubmit)} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="rem-app">
                    Application
                  </label>
                  <select
                    id="rem-app"
                    {...form.register('applicationId')}
                    className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Select an application...</option>
                    {applications.map((app) => (
                      <option key={app.id} value={app.id}>
                        {app.company.name} — {app.jobTitle}
                      </option>
                    ))}
                  </select>
                  {form.formState.errors.applicationId && (
                    <p className="mt-1 text-xs text-destructive-text">
                      {form.formState.errors.applicationId.message}
                    </p>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium" htmlFor="rem-type">
                      Type
                    </label>
                    <select
                      id="rem-type"
                      {...form.register('type')}
                      className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {Object.values(ReminderType).map((t) => (
                        <option key={t} value={t}>
                          {t.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium" htmlFor="rem-due">
                      Due Date & Time ({userTimeZone})
                    </label>
                    <Input id="rem-due" type="datetime-local" {...form.register('dueAt')} />
                    {form.formState.errors.dueAt && (
                      <p className="mt-1 text-xs text-destructive-text">
                        {form.formState.errors.dueAt.message}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="rem-title">
                    Reminder Title
                  </label>
                  <Input
                    id="rem-title"
                    placeholder="e.g., Follow up with hiring manager"
                    {...form.register('title')}
                  />
                  {form.formState.errors.title && (
                    <p className="mt-1 text-xs text-destructive-text">
                      {form.formState.errors.title.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium" htmlFor="rem-msg">
                    Notes (optional)
                  </label>
                  <textarea
                    id="rem-msg"
                    rows={2}
                    {...form.register('message')}
                    className="w-full rounded-md border border-input bg-card p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  {form.formState.errors.message && (
                    <p className="mt-1 text-xs text-destructive-text">
                      {form.formState.errors.message.message}
                    </p>
                  )}
                </div>

                {serverError && (
                  <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text">
                    {serverError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createMutation.isPending}>
                    {createMutation.isPending ? 'Creating...' : 'Create Reminder'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deletingReminder)}
        title="Delete reminder?"
        description={`Permanently remove "${deletingReminder?.title}"?`}
        confirmLabel="Delete"
        destructive
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeletingReminder(null)}
        onConfirm={async () => {
          if (!deletingReminder) return;
          setActionError(null);
          try {
            await deleteMutation.mutateAsync(deletingReminder.id);
            setDeletingReminder(null);
          } catch (err) {
            setActionError(
              err instanceof ApiClientError ? err.message : 'Unable to delete reminder.',
            );
            setDeletingReminder(null);
          }
        }}
      />
    </div>
  );
}
