import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_TIMEZONE,
  type InterviewItem,
  InterviewOutcome,
  InterviewType,
} from '@jobtrack/shared';
import { ArrowLeft, ArrowRight, Calendar, FileText } from 'lucide-react';
import { useState } from 'react';
import { type FieldErrors, useForm } from 'react-hook-form';
import { ModalShell } from '@/components/shared/ModalShell';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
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
  const [activeTab, setActiveTab] = useState<'schedule' | 'prep'>('schedule');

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

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleInvalid = (errs: FieldErrors<InterviewFormValues>) => {
    if (
      errs.applicationId ||
      errs.roundName ||
      errs.scheduledAt ||
      errs.timezone ||
      errs.durationMinutes
    ) {
      setActiveTab('schedule');
    } else {
      setActiveTab('prep');
    }
  };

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
    <ModalShell
      open={open}
      titleId="interview-modal-title"
      title={isEditing ? 'Edit Interview Round' : 'Schedule Interview Round'}
      description="Automatic 24h and 1h reminders are scheduled for upcoming rounds."
      closeLabel="Close modal"
      onClose={onClose}
      maxWidthClassName="sm:max-w-2xl"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {activeTab === 'schedule' ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => setActiveTab('prep')}
              >
                <span>Next: Prep & Link</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => setActiveTab('schedule')}
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to Schedule</span>
              </Button>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="interview-form"
              className="w-full sm:w-auto"
              disabled={isPending}
            >
              {isPending ? 'Saving...' : isEditing ? 'Update Interview' : 'Schedule Interview'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Interview form sections"
          className="grid grid-cols-2 gap-1.5 rounded-xl border bg-muted/50 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'schedule'}
            onClick={() => setActiveTab('schedule')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeTab === 'schedule'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>1. Round & Schedule</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'prep'}
            onClick={() => setActiveTab('prep')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              activeTab === 'prep'
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>2. Prep & Feedback</span>
          </button>
        </div>

        <form
          id="interview-form"
          onSubmit={(e) => void form.handleSubmit(onSubmit, handleInvalid)(e)}
        >
          {serverError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive-text"
            >
              {serverError}
            </div>
          )}

          <div
            className={
              activeTab === 'schedule' ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2' : 'hidden'
            }
          >
            <FormField
              label="Application"
              htmlFor="int-app"
              className="sm:col-span-2"
              error={form.formState.errors.applicationId?.message}
            >
              <Select id="int-app" disabled={isEditing} {...form.register('applicationId')}>
                <option value="">Select an application...</option>
                {applications.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.company.name} — {app.jobTitle}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Round Name"
              htmlFor="int-round"
              error={form.formState.errors.roundName?.message}
            >
              <Input
                id="int-round"
                placeholder="e.g., Technical Architecture"
                {...form.register('roundName')}
              />
            </FormField>

            <FormField label="Interview Type" htmlFor="int-type">
              <Select id="int-type" {...form.register('interviewType')}>
                {Object.values(InterviewType).map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Date & Time"
              htmlFor="int-when"
              error={form.formState.errors.scheduledAt?.message}
            >
              <Input id="int-when" type="datetime-local" {...form.register('scheduledAt')} />
            </FormField>

            <FormField
              label="Interview Timezone"
              htmlFor="int-tz"
              error={form.formState.errors.timezone?.message}
            >
              <Select id="int-tz" {...form.register('timezone')}>
                {tzOptions.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField
              label="Duration (min)"
              htmlFor="int-duration"
              error={form.formState.errors.durationMinutes?.message}
            >
              <Input
                id="int-duration"
                type="number"
                min={5}
                max={480}
                {...form.register('durationMinutes', { valueAsNumber: true })}
              />
            </FormField>

            <FormField label="Outcome" htmlFor="int-outcome">
              <Select id="int-outcome" {...form.register('outcome')}>
                {Object.values(InterviewOutcome).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          <div
            className={activeTab === 'prep' ? 'grid grid-cols-1 gap-3.5 sm:grid-cols-2' : 'hidden'}
          >
            <FormField
              label="Meeting URL"
              htmlFor="int-url"
              error={form.formState.errors.meetingUrl?.message}
            >
              <Input
                id="int-url"
                type="url"
                placeholder="https://meet.google.com/..."
                {...form.register('meetingUrl')}
              />
            </FormField>

            <FormField label="Interviewer Name" htmlFor="int-interviewer">
              <Input
                id="int-interviewer"
                placeholder="Name or panel"
                {...form.register('interviewerName')}
              />
            </FormField>

            <FormField
              label="Preparation Notes & Topics"
              htmlFor="int-prep"
              className="sm:col-span-2"
            >
              <Textarea id="int-prep" rows={3} {...form.register('preparationNotes')} />
            </FormField>

            <FormField
              label="Feedback & Follow-up"
              htmlFor="int-feedback"
              className="sm:col-span-2"
            >
              <Textarea id="int-feedback" rows={3} {...form.register('feedback')} />
            </FormField>
          </div>
        </form>
      </div>
    </ModalShell>
  );
}
