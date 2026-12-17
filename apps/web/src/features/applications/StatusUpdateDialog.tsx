import { zodResolver } from '@hookform/resolvers/zod';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useApplicationMutations, useApplicationStatuses } from '@/hooks/use-applications';
import { ApiClientError } from '@/lib/api-client';
import { type StatusUpdateFormValues, statusUpdateSchema } from '@/schemas/application.schema';

interface StatusUpdateDialogProps {
  open: boolean;
  applicationId: string;
  currentStatusId: string;
  initialTargetStatusId?: string;
  applicationTitle: string;
  onClose: () => void;
}

export function StatusUpdateDialog({
  open,
  applicationId,
  currentStatusId,
  initialTargetStatusId,
  applicationTitle,
  onClose,
}: StatusUpdateDialogProps) {
  const { data: statusesRaw } = useApplicationStatuses();
  const statuses = Array.isArray(statusesRaw) ? statusesRaw : [];
  const { updateStatus } = useApplicationMutations();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<StatusUpdateFormValues>({
    resolver: zodResolver(statusUpdateSchema),
    defaultValues: {
      statusId: initialTargetStatusId ?? currentStatusId,
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    reset({
      statusId: initialTargetStatusId ?? currentStatusId,
      notes: '',
    });
  }, [open, currentStatusId, initialTargetStatusId, reset]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const onSubmit = async (values: StatusUpdateFormValues) => {
    setSubmitError(null);
    try {
      await updateStatus.mutateAsync({
        id: applicationId,
        payload: {
          statusId: values.statusId,
          notes: values.notes.trim() || undefined,
        },
      });
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof ApiClientError ? err.message : 'Unable to update application status.',
      );
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
    >
      <Card className="w-full max-w-md">
        <CardHeader className="flex flex-row items-start justify-between gap-2">
          <div>
            <CardTitle id="status-dialog-title">Update Application Status</CardTitle>
            <CardDescription>{applicationTitle}</CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close status dialog"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
            {submitError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive-text"
              >
                {submitError}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="statusId" className="text-xs font-medium">
                New status
              </label>
              <select
                id="statusId"
                className="flex h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('statusId')}
              >
                {statuses.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
              {errors.statusId && (
                <p className="text-xs text-destructive-text">{errors.statusId.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="status-notes" className="text-xs font-medium">
                Status transition notes (optional)
              </label>
              <textarea
                id="status-notes"
                rows={3}
                placeholder="e.g., Completed HR screening call, moving to technical round"
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('notes')}
              />
              {errors.notes && (
                <p className="text-xs text-destructive-text">{errors.notes.message}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateStatus.isPending}>
                {updateStatus.isPending ? 'Updating...' : 'Save Status'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
