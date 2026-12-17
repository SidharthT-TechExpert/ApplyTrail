import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ApplicationDetail,
  type ApplicationDuplicateMatch,
  EmploymentType,
  Priority,
  WorkMode,
} from '@jobtrack/shared';
import { Link2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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

const SELECT_CLASS =
  'flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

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
    }
    // Intentionally exclude defaultAppliedStatusId so resolving statuses does not wipe dirty input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialApplication, reset, user?.timezone]);

  useEffect(() => {
    if (open && !isEditing && !isDirty && !getValues('currentStatusId') && defaultAppliedStatusId) {
      setValue('currentStatusId', defaultAppliedStatusId);
    }
  }, [open, isEditing, isDirty, defaultAppliedStatusId, getValues, setValue]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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
      if (res.draft.companyName)
        setValue('companyName', res.draft.companyName, { shouldDirty: true });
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
      if (res.draft.salaryMin)
        setValue('salaryMin', String(res.draft.salaryMin), { shouldDirty: true });
      if (res.draft.salaryMax)
        setValue('salaryMax', String(res.draft.salaryMax), { shouldDirty: true });
      if (res.draft.salaryCurrency) {
        setValue('salaryCurrency', res.draft.salaryCurrency, { shouldDirty: true });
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
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-form-title"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-sm"
    >
      <Card className="my-6 w-full max-w-2xl">
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle id="app-form-title">
              {isEditing ? 'Edit Application' : 'Add Job Application'}
            </CardTitle>
            <CardDescription>
              {isEditing
                ? 'Update application metadata without altering status history.'
                : 'Paste a public job URL to prefill details or enter manually.'}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close application modal"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </CardHeader>

        <CardContent className="space-y-5">
          {!isEditing && (
            <div className="space-y-2 rounded-md border bg-muted/40 p-3">
              <label htmlFor="extract-job-url" className="text-xs font-medium">
                Extract from public job URL
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="extract-job-url"
                  type="url"
                  placeholder="https://company.com/careers/role"
                  value={extractUrlInput}
                  onChange={(e) => setExtractUrlInput(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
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
              className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
            >
              <p className="font-medium">Potential duplicate application detected:</p>
              <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
                {duplicates.map((dup) => (
                  <li key={dup.id}>
                    {dup.companyName} — {dup.jobTitle} ({dup.statusName})
                  </li>
                ))}
              </ul>
              <label className="mt-2 flex items-center gap-2 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={confirmedDuplicate}
                  onChange={(e) => setConfirmedDuplicate(e.target.checked)}
                />
                <span>Continue and save as a separate application</span>
              </label>
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
            >
              {submitError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="companyName" className="text-xs font-medium">
                  Company name *
                </label>
                <Input id="companyName" {...register('companyName')} />
                {errors.companyName && (
                  <p className="text-xs text-destructive-text">{errors.companyName.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="jobTitle" className="text-xs font-medium">
                  Job title *
                </label>
                <Input id="jobTitle" {...register('jobTitle')} />
                {errors.jobTitle && (
                  <p className="text-xs text-destructive-text">{errors.jobTitle.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="jobUrl" className="text-xs font-medium">
                  Job application URL
                </label>
                <Input id="jobUrl" type="url" {...register('jobUrl')} />
                {errors.jobUrl && (
                  <p className="text-xs text-destructive-text">{errors.jobUrl.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="companyWebsite" className="text-xs font-medium">
                  Company website
                </label>
                <Input id="companyWebsite" type="url" {...register('companyWebsite')} />
                {errors.companyWebsite && (
                  <p className="text-xs text-destructive-text">{errors.companyWebsite.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="companyLocation" className="text-xs font-medium">
                  Company HQ / location
                </label>
                <Input
                  id="companyLocation"
                  placeholder="San Francisco / Bengaluru"
                  {...register('companyLocation')}
                />
                {errors.companyLocation && (
                  <p className="text-xs text-destructive-text">{errors.companyLocation.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="location" className="text-xs font-medium">
                  Job location
                </label>
                <Input id="location" placeholder="Bengaluru / Remote" {...register('location')} />
                {errors.location && (
                  <p className="text-xs text-destructive-text">{errors.location.message}</p>
                )}
              </div>

              <div className="space-y-1">
                <label htmlFor="workMode" className="text-xs font-medium">
                  Work mode
                </label>
                <select id="workMode" className={SELECT_CLASS} {...register('workMode')}>
                  <option value="">Select mode</option>
                  {Object.values(WorkMode).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="employmentType" className="text-xs font-medium">
                  Employment type
                </label>
                <select
                  id="employmentType"
                  className={SELECT_CLASS}
                  {...register('employmentType')}
                >
                  <option value="">Select type</option>
                  {Object.values(EmploymentType).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="experienceLevel" className="text-xs font-medium">
                  Experience level
                </label>
                <Input
                  id="experienceLevel"
                  placeholder="Mid / Senior / Staff"
                  {...register('experienceLevel')}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="jobSourceId" className="text-xs font-medium">
                  Job source
                </label>
                <select id="jobSourceId" className={SELECT_CLASS} {...register('jobSourceId')}>
                  <option value="">Select source</option>
                  {sources.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {!isEditing && (
                <div className="space-y-1">
                  <label htmlFor="currentStatusId" className="text-xs font-medium">
                    Initial status
                  </label>
                  <select
                    id="currentStatusId"
                    className={SELECT_CLASS}
                    {...register('currentStatusId')}
                  >
                    {statuses.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="priority" className="text-xs font-medium">
                  Priority
                </label>
                <select id="priority" className={SELECT_CLASS} {...register('priority')}>
                  {Object.values(Priority).map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="appliedAt" className="text-xs font-medium">
                  Applied date
                </label>
                <Input id="appliedAt" type="date" {...register('appliedAt')} />
              </div>

              {!isEditing && (
                <div className="space-y-1">
                  <label htmlFor="followUpAt" className="text-xs font-medium">
                    Follow-up reminder date
                  </label>
                  <Input id="followUpAt" type="date" {...register('followUpAt')} />
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="salaryMin" className="text-xs font-medium">
                  Min salary
                </label>
                <Input id="salaryMin" type="number" min={0} {...register('salaryMin')} />
                {errors.salaryMin && (
                  <p className="text-xs text-destructive-text">{errors.salaryMin.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <label htmlFor="salaryMax" className="text-xs font-medium">
                  Max salary
                </label>
                <Input id="salaryMax" type="number" min={0} {...register('salaryMax')} />
                {errors.salaryMax && (
                  <p className="text-xs text-destructive-text">{errors.salaryMax.message}</p>
                )}
              </div>
              <div className="space-y-1">
                <label htmlFor="salaryCurrency" className="text-xs font-medium">
                  Currency
                </label>
                <Input id="salaryCurrency" {...register('salaryCurrency')} />
              </div>
            </div>

            {tags.length > 0 && (
              <div className="space-y-1.5">
                <span className="text-xs font-medium">Tags</span>
                <div className="flex flex-wrap gap-2">
                  {tags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(tag.id)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          active
                            ? 'border-primary bg-primary/10 text-foreground'
                            : 'text-muted-foreground'
                        }`}
                      >
                        {tag.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="jobDescription" className="text-xs font-medium">
                Job description (optional)
              </label>
              <textarea
                id="jobDescription"
                rows={3}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('jobDescription')}
              />
              {errors.jobDescription && (
                <p className="text-xs text-destructive-text">{errors.jobDescription.message}</p>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="notes" className="text-xs font-medium">
                Personal notes
              </label>
              <textarea
                id="notes"
                rows={3}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('notes')}
              />
              {errors.notes && (
                <p className="text-xs text-destructive-text">{errors.notes.message}</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={isPending}>
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving...' : isEditing ? 'Save Changes' : 'Save Application'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
