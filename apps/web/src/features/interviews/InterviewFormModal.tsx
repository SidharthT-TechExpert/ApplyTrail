import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_TIMEZONE,
  type InterviewItem,
  InterviewOutcome,
  InterviewType,
} from '@jobtrack/shared';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useApplicationsList } from '@/hooks/use-applications';
import { useAuth } from '@/hooks/use-auth';
import { useCreateInterviewMutation, useUpdateInterviewMutation } from '@/hooks/use-engagement';
import { ApiClientError } from '@/lib/api-client';
import { dateTimeLocalToIso, formatDateTimeLocalInput } from '@/lib/date-utils';
import { type InterviewFormValues, interviewFormSchema } from '@/schemas/engagement.schema';

const INTERVIEW_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Australia/Sydney',
];

interface InterviewFormModalProps {
  open: boolean;
  initialInterview?: InterviewItem | null;
  defaultApplicationId?: string;
  onClose: () => void;
}

export function InterviewFormModal({
  open,
  initialInterview,
  defaultApplicationId,
  onClose,
}: InterviewFormModalProps) {
  const { user } = useAuth();
  const activeTimeZone = initialInterview?.timezone ?? user?.timezone ?? DEFAULT_TIMEZONE;
  const { data: appsData } = useApplicationsList({ archiveState: 'active', limit: 100 });
  const applications = appsData?.items ?? [];

  const createMutation = useCreateInterviewMutation();
  const updateMutation = useUpdateInterviewMutation();
  const [serverError, setServerError] = useState<string | null>(null);

  const isEditing = Boolean(initialInterview);

  const tzOptions = INTERVIEW_TIMEZONES.includes(activeTimeZone)
    ? INTERVIEW_TIMEZONES
    : [activeTimeZone, ...INTERVIEW_TIMEZONES];

  const form = useForm<InterviewFormValues>({
    resolver: zodResolver(interviewFormSchema),
    defaultValues: {
      applicationId: initialInterview?.applicationId ?? defaultApplicationId ?? '',
      roundName: initialInterview?.roundName ?? '',
      interviewType: initialInterview?.interviewType ?? InterviewType.TECHNICAL,
      scheduledAt: formatDateTimeLocalInput(
        initialInterview?.scheduledAt ?? new Date(Date.now() + 24 * 3_600_000).toISOString(),
        activeTimeZone,
      ),
      durationMinutes: initialInterview?.durationMinutes ?? 60,
      timezone: activeTimeZone,
      meetingUrl: initialInterview?.meetingUrl ?? '',
      interviewerName: initialInterview?.interviewerName ?? '',
      interviewerDetails: initialInterview?.interviewerDetails ?? '',
      preparationNotes: initialInterview?.preparationNotes ?? '',
      questionsToPrepare: initialInterview?.questionsToPrepare ?? '',
      outcome: initialInterview?.outcome ?? InterviewOutcome.UPCOMING,
      feedback: initialInterview?.feedback ?? '',
      followUpNotes: initialInterview?.followUpNotes ?? '',
    },
  });

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isPending = createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values: InterviewFormValues) => {
    setServerError(null);
    const scheduledIso = dateTimeLocalToIso(values.scheduledAt, values.timezone);
    try {
      if (initialInterview) {
        await updateMutation.mutateAsync({
          id: initialInterview.id,
          payload: {
            roundName: values.roundName,
            interviewType: values.interviewType,
            scheduledAt: scheduledIso,
            durationMinutes: values.durationMinutes,
            timezone: values.timezone,
            meetingUrl: values.meetingUrl || undefined,
            interviewerName: values.interviewerName || undefined,
            interviewerDetails: values.interviewerDetails || undefined,
            preparationNotes: values.preparationNotes || undefined,
            questionsToPrepare: values.questionsToPrepare || undefined,
            outcome: values.outcome,
            feedback: values.feedback || undefined,
            followUpNotes: values.followUpNotes || undefined,
          },
        });
      } else {
        await createMutation.mutateAsync({
          applicationId: values.applicationId,
          roundName: values.roundName,
          interviewType: values.interviewType,
          scheduledAt: scheduledIso,
          durationMinutes: values.durationMinutes,
          timezone: values.timezone,
          meetingUrl: values.meetingUrl || undefined,
          interviewerName: values.interviewerName || undefined,
          interviewerDetails: values.interviewerDetails || undefined,
          preparationNotes: values.preparationNotes || undefined,
          questionsToPrepare: values.questionsToPrepare || undefined,
          outcome: values.outcome,
          feedback: values.feedback || undefined,
          followUpNotes: values.followUpNotes || undefined,
        });
      }
      onClose();
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to save interview.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="interview-modal-title"
    >
      <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto shadow-lg">
        <CardHeader className="flex flex-row items-start justify-between gap-4 border-b">
          <div>
            <CardTitle id="interview-modal-title">
              {isEditing ? 'Edit Interview Round' : 'Schedule Interview Round'}
            </CardTitle>
            <CardDescription>
              Automatic 24h and 1h reminders are scheduled for upcoming rounds.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Close modal"
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </CardHeader>

        <CardContent className="p-5">
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium" htmlFor="int-app">
                  Application
                </label>
                <select
                  id="int-app"
                  disabled={isEditing}
                  {...form.register('applicationId')}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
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

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-round">
                  Round Name
                </label>
                <Input
                  id="int-round"
                  placeholder="e.g., Technical Architecture"
                  {...form.register('roundName')}
                />
                {form.formState.errors.roundName && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {form.formState.errors.roundName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-type">
                  Interview Type
                </label>
                <select
                  id="int-type"
                  {...form.register('interviewType')}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {Object.values(InterviewType).map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-when">
                  Date & Time
                </label>
                <Input id="int-when" type="datetime-local" {...form.register('scheduledAt')} />
                {form.formState.errors.scheduledAt && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {form.formState.errors.scheduledAt.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-tz">
                  Interview Timezone
                </label>
                <select
                  id="int-tz"
                  {...form.register('timezone')}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {tzOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
                {form.formState.errors.timezone && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {form.formState.errors.timezone.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-duration">
                  Duration (min)
                </label>
                <Input
                  id="int-duration"
                  type="number"
                  min={5}
                  max={480}
                  {...form.register('durationMinutes', { valueAsNumber: true })}
                />
                {form.formState.errors.durationMinutes && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {form.formState.errors.durationMinutes.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-outcome">
                  Outcome
                </label>
                <select
                  id="int-outcome"
                  {...form.register('outcome')}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {Object.values(InterviewOutcome).map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-url">
                  Meeting URL
                </label>
                <Input
                  id="int-url"
                  type="url"
                  placeholder="https://meet.google.com/..."
                  {...form.register('meetingUrl')}
                />
                {form.formState.errors.meetingUrl && (
                  <p className="mt-1 text-xs text-destructive-text">
                    {form.formState.errors.meetingUrl.message}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium" htmlFor="int-interviewer">
                  Interviewer Name
                </label>
                <Input
                  id="int-interviewer"
                  placeholder="Name or panel"
                  {...form.register('interviewerName')}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium" htmlFor="int-prep">
                  Preparation Notes & Topics
                </label>
                <textarea
                  id="int-prep"
                  rows={2}
                  {...form.register('preparationNotes')}
                  className="w-full rounded-md border border-input bg-card p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium" htmlFor="int-feedback">
                  Feedback & Follow-up
                </label>
                <textarea
                  id="int-feedback"
                  rows={2}
                  {...form.register('feedback')}
                  className="w-full rounded-md border border-input bg-card p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>

            {serverError && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text">
                {serverError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : isEditing ? 'Update Interview' : 'Schedule Interview'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
