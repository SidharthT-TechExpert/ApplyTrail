import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_TIMEZONE,
  type ReminderItem,
  ReminderStatus,
  ReminderType,
} from '@jobtrack/shared';
import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { ModalShell } from '@/components/shared/ModalShell';
import { ReminderCard } from '@/components/shared/ReminderCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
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
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Follow-ups & Reminders</h1>
          <p className="text-sm text-muted-foreground">
            Manage follow-up check-ins, no-response alerts, and custom reminders.
          </p>
        </div>

        <Button type="button" className="w-full sm:w-auto" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>New Reminder</span>
        </Button>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive-text"
        >
          {actionError}
        </div>
      )}

      <div className="grid w-full grid-cols-2 rounded-xl border bg-muted p-1 sm:inline-flex sm:w-auto">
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

      <ModalShell
        open={modalOpen}
        titleId="reminder-modal-title"
        title="Create Follow-up Reminder"
        description="Scheduled via Redis + BullMQ and backed by PostgreSQL."
        closeLabel="Close modal"
        onClose={() => setModalOpen(false)}
        maxWidthClassName="sm:max-w-lg"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={() => setModalOpen(false)}
              disabled={createMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="reminder-form"
              className="w-full sm:w-auto"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? 'Creating...' : 'Create Reminder'}
            </Button>
          </div>
        }
      >
        <form
          id="reminder-form"
          onSubmit={(e) => void form.handleSubmit(onCreateSubmit)(e)}
          className="space-y-4"
        >
          {serverError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive-text"
            >
              {serverError}
            </div>
          )}

          <FormField
            label="Application"
            htmlFor="rem-app"
            error={form.formState.errors.applicationId?.message}
          >
            <Select id="rem-app" {...form.register('applicationId')}>
              <option value="">Select an application...</option>
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.company.name} — {app.jobTitle}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <FormField label="Type" htmlFor="rem-type">
              <Select id="rem-type" {...form.register('type')}>
                {Object.values(ReminderType).map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label={`Due Date & Time (${userTimeZone})`}
              htmlFor="rem-due"
              error={form.formState.errors.dueAt?.message}
            >
              <Input id="rem-due" type="datetime-local" {...form.register('dueAt')} />
            </FormField>
          </div>

          <FormField
            label="Reminder Title"
            htmlFor="rem-title"
            error={form.formState.errors.title?.message}
          >
            <Input
              id="rem-title"
              placeholder="e.g., Follow up with hiring manager"
              {...form.register('title')}
            />
          </FormField>

          <FormField
            label="Notes (optional)"
            htmlFor="rem-msg"
            error={form.formState.errors.message?.message}
          >
            <Textarea
              id="rem-msg"
              rows={2}
              placeholder="Any message or context for this follow-up..."
              {...form.register('message')}
            />
          </FormField>
        </form>
      </ModalShell>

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
