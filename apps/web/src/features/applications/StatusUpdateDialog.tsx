import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ModalShell } from '@/components/shared/ModalShell';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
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
    <ModalShell
      open={open}
      titleId="status-dialog-title"
      title="Update Application Status"
      description={applicationTitle}
      closeLabel="Close status dialog"
      onClose={onClose}
      maxWidthClassName="sm:max-w-md"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            className="w-full sm:w-auto"
            onClick={onClose}
            disabled={updateStatus.isPending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="status-update-form"
            className="w-full sm:w-auto"
            disabled={updateStatus.isPending}
          >
            {updateStatus.isPending ? 'Updating...' : 'Save Status'}
          </Button>
        </div>
      }
    >
      <form
        id="status-update-form"
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        className="space-y-4"
      >
        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive-text"
          >
            {submitError}
          </div>
        )}

        <FormField label="New status" htmlFor="statusId" error={errors.statusId?.message}>
          <Select id="statusId" {...register('statusId')}>
            {statuses.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          label="Status transition notes (optional)"
          htmlFor="status-notes"
          error={errors.notes?.message}
        >
          <Textarea
            id="status-notes"
            rows={3}
            placeholder="e.g., Completed HR screening call, moving to technical round"
            {...register('notes')}
          />
        </FormField>
      </form>
    </ModalShell>
  );
}
