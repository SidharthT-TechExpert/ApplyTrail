import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ApplicationDetail,
  type ApplicationDuplicateMatch,
  EmploymentType,
  Priority,
  WorkMode,
} from '@jobtrack/shared';
import { Briefcase, ChevronDown, ChevronUp, Link2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ModalShell } from '@/components/shared/ModalShell';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  useApplicationMutations,
  useApplicationStatuses,
  useJobSources,
  useTags,
} from '@/hooks/use-applications';
import { useAuth } from '@/hooks/use-auth';
import { ApiClientError } from '@/lib/api-client';
import { dateInputToIso, formatDateInput } from '@/lib/date-utils';
import { type ApplicationFormValues, applicationFormSchema } from '@/schemas/application.schema';

interface ApplicationFormModalProps {
  open: boolean;
  initialApplication?: ApplicationDetail | null;
  onClose: () => void;
  onSaved?: (saved: ApplicationDetail) => void;
}

export function ApplicationFormModal({
  open,
  initialApplication,
  onClose,
  onSaved,
}: ApplicationFormModalProps) {
  const isEditing = Boolean(initialApplication);
  const { user } = useAuth();
  const { data: statusesRaw } = useApplicationStatuses();
  const { data: sourcesRaw } = useJobSources();
  const { data: tagsRaw } = useTags();
  const statuses = Array.isArray(statusesRaw) ? statusesRaw : [];
  const sources = Array.isArray(sourcesRaw) ? sourcesRaw : [];
  const tags = Array.isArray(tagsRaw) ? tagsRaw : [];
  const { create, update, extractUrl, checkDuplicates } = useApplicationMutations();

  const [extractUrlInput, setExtractUrlInput] = useState('');
  const [extractMessage, setExtractMessage] = useState<string | null>(null);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [duplicates, setDuplicates] = useState<ApplicationDuplicateMatch[]>([]);
  const [confirmedDuplicate, setConfirmedDuplicate] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  const defaultAppliedStatusId =
    statuses.find((s) => s.slug === 'applied')?.id ?? statuses[0]?.id ?? '';

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
    defaultValues: {
      companyName: '',
      companyWebsite: '',
      companyLocation: '',
      jobTitle: '',
      jobUrl: '',
      location: '',
      workMode: '',
      employmentType: '',
      salaryMin: '',
      salaryMax: '',
      salaryCurrency: 'INR',
      experienceLevel: '',
      jobDescription: '',
      jobSourceId: '',
      currentStatusId: defaultAppliedStatusId,
      appliedAt: '',
      priority: Priority.MEDIUM,
      notes: '',
      followUpAt: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setExtractMessage(null);
    setDuplicates([]);
    setConfirmedDuplicate(false);
    setSubmitError(null);

    if (initialApplication) {
      reset({
        companyName: initialApplication.company.name,
        companyWebsite: initialApplication.company.website ?? '',
        companyLocation: initialApplication.company.location ?? '',
        jobTitle: initialApplication.jobTitle,
        jobUrl: initialApplication.jobUrl ?? '',
        location: initialApplication.location ?? '',
        workMode: initialApplication.workMode ?? '',
        employmentType: initialApplication.employmentType ?? '',
        salaryMin: initialApplication.salaryMin ? String(initialApplication.salaryMin) : '',
        salaryMax: initialApplication.salaryMax ? String(initialApplication.salaryMax) : '',
        salaryCurrency: initialApplication.salaryCurrency ?? 'INR',
        experienceLevel: initialApplication.experienceLevel ?? '',
        jobDescription: initialApplication.jobDescription ?? '',
        jobSourceId: initialApplication.jobSource?.id ?? '',
        currentStatusId: initialApplication.currentStatus.id,
        appliedAt: formatDateInput(initialApplication.appliedAt, user?.timezone),
        priority: initialApplication.priority,
        notes: initialApplication.notes ?? '',
        followUpAt: '',
      });
      setSelectedTagIds(initialApplication.tags.map((t) => t.id));
      setShowMoreDetails(
        Boolean(
          initialApplication.company.website ||
          initialApplication.company.location ||
          initialApplication.salaryMin ||
          initialApplication.salaryMax ||
          initialApplication.jobDescription,
        ),
      );
    } else {
      reset({
        companyName: '',
        companyWebsite: '',
        companyLocation: '',
        jobTitle: '',
        jobUrl: '',
        location: '',
        workMode: '',
        employmentType: '',
        salaryMin: '',
        salaryMax: '',
        salaryCurrency: 'INR',
        experienceLevel: '',
        jobDescription: '',
        jobSourceId: '',
        currentStatusId: defaultAppliedStatusId,
        appliedAt: formatDateInput(new Date().toISOString(), user?.timezone),
        priority: Priority.MEDIUM,
        notes: '',
        followUpAt: '',
      });
      setSelectedTagIds([]);
      setExtractUrlInput('');
      setShowMoreDetails(false);
    }
    // Intentionally exclude defaultAppliedStatusId so resolving statuses does not wipe dirty input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialApplication, reset, user?.timezone]);

  useEffect(() => {
    if (open && !isEditing && !isDirty && !getValues('currentStatusId') && defaultAppliedStatusId) {
      setValue('currentStatusId', defaultAppliedStatusId);
    }
  }, [open, isEditing, isDirty, defaultAppliedStatusId, getValues, setValue]);

  const hasSecondaryError = Boolean(
    errors.companyWebsite ||
    errors.companyLocation ||
    errors.salaryMin ||
    errors.salaryMax ||
    errors.salaryCurrency ||
    errors.jobDescription,
  );
  const detailsExpanded = showMoreDetails || hasSecondaryError;

  const handleExtractUrl = async () => {
    if (!extractUrlInput.trim()) return;
    setExtractMessage(null);
    setDuplicates([]);
    try {
      const res = await extractUrl.mutateAsync(extractUrlInput.trim());
      setExtractMessage(res.message);
      setDuplicates(res.duplicates);
      setConfirmedDuplicate(false);
      if (res.draft.jobUrl) setValue('jobUrl', res.draft.jobUrl, { shouldDirty: true });
      if (res.draft.companyName) {
        setValue('companyName', res.draft.companyName, { shouldDirty: true });
      }
      if (res.draft.companyWebsite) {
        setValue('companyWebsite', res.draft.companyWebsite, { shouldDirty: true });
      }
      if (res.draft.jobTitle) setValue('jobTitle', res.draft.jobTitle, { shouldDirty: true });
      if (res.draft.location) setValue('location', res.draft.location, { shouldDirty: true });
      if (res.draft.jobDescription) {
        setValue('jobDescription', res.draft.jobDescription, { shouldDirty: true });
      }
      if (res.draft.workMode) setValue('workMode', res.draft.workMode, { shouldDirty: true });
      if (res.draft.employmentType) {
        setValue('employmentType', res.draft.employmentType, { shouldDirty: true });
      }
      if (res.draft.salaryMin) {
        setValue('salaryMin', String(res.draft.salaryMin), { shouldDirty: true });
      }
      if (res.draft.salaryMax) {
        setValue('salaryMax', String(res.draft.salaryMax), { shouldDirty: true });
      }
      if (res.draft.salaryCurrency) {
        setValue('salaryCurrency', res.draft.salaryCurrency, { shouldDirty: true });
      }
      if (
        res.draft.companyWebsite ||
        res.draft.salaryMin ||
        res.draft.salaryMax ||
        res.draft.jobDescription
      ) {
        setShowMoreDetails(true);
      }
    } catch (err) {
      setValue('jobUrl', extractUrlInput.trim(), { shouldDirty: true });
      setExtractMessage(
        err instanceof ApiClientError
          ? `${err.message}. You can fill the form manually below.`
          : 'Extraction failed. Fill the form manually below.',
      );
    }
  };

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const onSubmit = async (values: ApplicationFormValues) => {
    setSubmitError(null);
    if (!isEditing && !confirmedDuplicate) {
      try {
        const matches = await checkDuplicates.mutateAsync({
          companyName: values.companyName,
          jobTitle: values.jobTitle,
          jobUrl: values.jobUrl || undefined,
        });
        if (matches.length > 0) {
          setDuplicates(matches);
          return;
        }
      } catch {
        // Proceed if duplicate precheck endpoint fails transiently
      }
    }

    const basePayload = {
      companyName: values.companyName.trim(),
      companyWebsite: values.companyWebsite.trim() || undefined,
      companyLocation: values.companyLocation.trim() || undefined,
      jobTitle: values.jobTitle.trim(),
      jobUrl: values.jobUrl.trim() || undefined,
      location: values.location.trim() || undefined,
      workMode: values.workMode || undefined,
      employmentType: values.employmentType || undefined,
      salaryMin: values.salaryMin ? Number(values.salaryMin) : undefined,
      salaryMax: values.salaryMax ? Number(values.salaryMax) : undefined,
      salaryCurrency: values.salaryCurrency.trim() || undefined,
      experienceLevel: values.experienceLevel.trim() || undefined,
      jobDescription: values.jobDescription.trim() || undefined,
      jobSourceId: values.jobSourceId || undefined,
      appliedAt: dateInputToIso(values.appliedAt),
      priority: values.priority,
      notes: values.notes.trim() || undefined,
      followUpAt: dateInputToIso(values.followUpAt),
      tagIds: selectedTagIds,
    };

    try {
      const saved = isEditing
        ? await update.mutateAsync({ id: initialApplication!.id, payload: basePayload })
        : await create.mutateAsync({
            ...basePayload,
            currentStatusId: values.currentStatusId || undefined,
          });
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof ApiClientError ? err.message : 'Unable to save application');
    }
  };

  const isPending = create.isPending || update.isPending;

  return (
    <ModalShell
      open={open}
      titleId="app-form-title"
      title={isEditing ? 'Edit Application' : 'Add Job Application'}
      description={
        isEditing
          ? 'Update application details without altering permanent status history.'
          : 'Paste a public job URL to prefill details or fill in manually.'
      }
      closeLabel="Close application modal"
      onClose={onClose}
      maxWidthClassName="sm:max-w-2xl lg:max-w-3xl"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="hidden text-xs text-muted-foreground sm:block">
            Fields marked with * are required.
          </p>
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
              form="application-form"
              className="w-full sm:w-auto"
              disabled={isPending}
            >
              {isPending ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Application'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4 sm:space-y-5">
        {!isEditing && (
          <div className="space-y-2.5 rounded-xl border border-primary/20 bg-accent/50 p-3.5 sm:p-4">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary/15 text-primary">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <label htmlFor="extract-job-url" className="text-xs font-semibold text-foreground">
                Quick prefill from job URL
              </label>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="extract-job-url"
                type="url"
                placeholder="https://company.com/careers/role"
                value={extractUrlInput}
                onChange={(e) => setExtractUrlInput(e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="outline"
                className="w-full shrink-0 sm:w-auto"
                onClick={() => void handleExtractUrl()}
                disabled={extractUrl.isPending || !extractUrlInput.trim()}
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                <span>{extractUrl.isPending ? 'Extracting...' : 'Extract'}</span>
              </Button>
            </div>
            {extractMessage && <p className="text-xs text-muted-foreground">{extractMessage}</p>}
          </div>
        )}

        {duplicates.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm"
          >
            <p className="font-medium">Potential duplicate application detected:</p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
              {duplicates.map((dup) => (
                <li key={dup.id}>
                  {dup.companyName} — {dup.jobTitle} ({dup.statusName})
                </li>
              ))}
            </ul>
            <label className="mt-2.5 flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={confirmedDuplicate}
                onChange={(e) => setConfirmedDuplicate(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary"
              />
              <span>Continue and save as a separate application</span>
            </label>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive-text"
          >
            {submitError}
          </div>
        )}

        <form
          id="application-form"
          onSubmit={(e) => void handleSubmit(onSubmit)(e)}
          className="space-y-4 sm:space-y-5"
          noValidate
        >
          <section className="space-y-3 rounded-xl border bg-muted/20 p-3.5 sm:p-4">
            <div className="flex items-center gap-2">
              <Briefcase className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Role & Company
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField
                label="Company name"
                htmlFor="companyName"
                required
                error={errors.companyName?.message}
              >
                <Input id="companyName" placeholder="e.g., Stripe" {...register('companyName')} />
              </FormField>

              <FormField
                label="Job title"
                htmlFor="jobTitle"
                required
                error={errors.jobTitle?.message}
              >
                <Input
                  id="jobTitle"
                  placeholder="e.g., Senior Backend Engineer"
                  {...register('jobTitle')}
                />
              </FormField>

              <FormField
                label="Job application URL"
                htmlFor="jobUrl"
                error={errors.jobUrl?.message}
              >
                <Input
                  id="jobUrl"
                  type="url"
                  placeholder="https://company.com/jobs/123"
                  {...register('jobUrl')}
                />
              </FormField>

              <FormField label="Job source" htmlFor="jobSourceId">
                <Select id="jobSourceId" {...register('jobSourceId')}>
                  <option value="">Select source</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </FormField>

              {!isEditing && (
                <FormField label="Initial status" htmlFor="currentStatusId">
                  <Select id="currentStatusId" {...register('currentStatusId')}>
                    {statuses.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </Select>
                </FormField>
              )}

              <FormField label="Applied date" htmlFor="appliedAt">
                <Input id="appliedAt" type="date" {...register('appliedAt')} />
              </FormField>
            </div>
          </section>

          <section className="space-y-3 rounded-xl border bg-muted/20 p-3.5 sm:p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Work Setup & Tracking
            </h3>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField label="Work mode" htmlFor="workMode">
                <Select id="workMode" {...register('workMode')}>
                  <option value="">Select mode</option>
                  {Object.values(WorkMode).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Job location" htmlFor="location" error={errors.location?.message}>
                <Input id="location" placeholder="Bengaluru / Remote" {...register('location')} />
              </FormField>

              <FormField label="Employment type" htmlFor="employmentType">
                <Select id="employmentType" {...register('employmentType')}>
                  <option value="">Select type</option>
                  {Object.values(EmploymentType).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Priority" htmlFor="priority">
                <Select id="priority" {...register('priority')}>
                  {Object.values(Priority).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </FormField>

              <FormField label="Experience level" htmlFor="experienceLevel">
                <Input
                  id="experienceLevel"
                  placeholder="Mid / Senior / Staff"
                  {...register('experienceLevel')}
                />
              </FormField>

              {!isEditing && (
                <FormField label="Follow-up reminder date" htmlFor="followUpAt" hint="Optional">
                  <Input id="followUpAt" type="date" {...register('followUpAt')} />
                </FormField>
              )}
            </div>

            {tags.length > 0 && (
              <div className="space-y-2 pt-1">
                <span className="block text-xs font-medium text-foreground">Tags</span>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(tag.id)}
                        className={`min-h-[36px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active
                            ? 'border-primary bg-primary/15 text-primary'
                            : 'bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                        }`}
                      >
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <FormField label="Personal notes" htmlFor="notes" error={errors.notes?.message}>
              <Textarea
                id="notes"
                rows={2}
                placeholder="Referral contact, key requirements, or prep reminders..."
                {...register('notes')}
              />
            </FormField>
          </section>

          <div className="rounded-xl border bg-card">
            <button
              type="button"
              aria-expanded={detailsExpanded}
              onClick={() => setShowMoreDetails((prev) => !prev)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left text-xs font-semibold text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-4"
            >
              <span>Compensation, Company Info & Job Description</span>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span>Optional</span>
                {detailsExpanded ? (
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </button>

            {detailsExpanded && (
              <div className="space-y-3.5 border-t p-3.5 sm:p-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <FormField
                    label="Company website"
                    htmlFor="companyWebsite"
                    error={errors.companyWebsite?.message}
                  >
                    <Input
                      id="companyWebsite"
                      type="url"
                      placeholder="https://company.com"
                      {...register('companyWebsite')}
                    />
                  </FormField>

                  <FormField
                    label="Company HQ / location"
                    htmlFor="companyLocation"
                    error={errors.companyLocation?.message}
                  >
                    <Input
                      id="companyLocation"
                      placeholder="San Francisco / Bengaluru"
                      {...register('companyLocation')}
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <FormField
                    label="Min salary"
                    htmlFor="salaryMin"
                    error={errors.salaryMin?.message}
                  >
                    <Input
                      id="salaryMin"
                      type="number"
                      min={0}
                      placeholder="0"
                      {...register('salaryMin')}
                    />
                  </FormField>

                  <FormField
                    label="Max salary"
                    htmlFor="salaryMax"
                    error={errors.salaryMax?.message}
                  >
                    <Input
                      id="salaryMax"
                      type="number"
                      min={0}
                      placeholder="0"
                      {...register('salaryMax')}
                    />
                  </FormField>

                  <FormField
                    label="Currency"
                    htmlFor="salaryCurrency"
                    className="col-span-2 sm:col-span-1"
                  >
                    <Input id="salaryCurrency" {...register('salaryCurrency')} />
                  </FormField>
                </div>

                <FormField
                  label="Job description (optional)"
                  htmlFor="jobDescription"
                  error={errors.jobDescription?.message}
                >
                  <Textarea
                    id="jobDescription"
                    rows={3}
                    placeholder="Paste role responsibilities or requirements..."
                    {...register('jobDescription')}
                  />
                </FormField>
              </div>
            )}
          </div>
        </form>
      </div>
    </ModalShell>
  );
}
