import type { InterviewItem } from '@jobtrack/shared';
import { Calendar as CalendarIcon, List, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { InterviewCard } from '@/components/shared/InterviewCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { InterviewFormModal } from '@/features/interviews/InterviewFormModal';
import { useAuth } from '@/hooks/use-auth';
import { useDeleteInterviewMutation, useInterviewsQuery } from '@/hooks/use-engagement';
import { ApiClientError } from '@/lib/api-client';
import { formatDateOnly } from '@/lib/date-utils';

export function InterviewsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const applicationFilter = searchParams.get('applicationId') ?? undefined;

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingInterview, setEditingInterview] = useState<InterviewItem | null>(null);
  const [deletingInterview, setDeletingInterview] = useState<InterviewItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    data: interviews = [],
    isLoading,
    error,
    refetch,
  } = useInterviewsQuery({
    applicationId: applicationFilter,
  });
  const deleteMutation = useDeleteInterviewMutation();

  const { upcoming, past, groupedByDay } = useMemo(() => {
    const now = Date.now();
    const upcomingList: InterviewItem[] = [];
    const pastList: InterviewItem[] = [];
    const dayMap = new Map<string, InterviewItem[]>();

    for (const item of interviews) {
      if (new Date(item.scheduledAt).getTime() >= now) {
        upcomingList.push(item);
      } else {
        pastList.push(item);
      }

      const dayKey = formatDateOnly(item.scheduledAt, user?.timezone);
      const list = dayMap.get(dayKey) ?? [];
      list.push(item);
      dayMap.set(dayKey, list);
    }

    return {
      upcoming: upcomingList,
      past: pastList.reverse(),
      groupedByDay: [...dayMap.entries()],
    };
  }, [interviews, user?.timezone]);

  if (isLoading) return <LoadingSkeleton rows={4} />;
  if (error) {
    return (
      <ErrorState
        message="Unable to load interviews."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Interviews</h1>
          <p className="text-sm text-muted-foreground">
            Track upcoming rounds, prep notes, outcomes, and automated reminders.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border bg-muted p-0.5">
            <Button
              type="button"
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
            >
              <List className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              List
            </Button>
            <Button
              type="button"
              variant={viewMode === 'calendar' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('calendar')}
            >
              <CalendarIcon className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Calendar
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingInterview(null);
              setModalOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Add Interview
          </Button>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive-text"
        >
          {actionError}
        </div>
      )}

      {interviews.length === 0 ? (
        <EmptyState
          title="No interviews scheduled yet"
          description="Schedule HR screenings, technical rounds, or final interviews from any active application."
          action={
            <Button type="button" onClick={() => setModalOpen(true)}>
              Schedule First Interview
            </Button>
          }
        />
      ) : viewMode === 'calendar' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groupedByDay.map(([day, items]) => (
            <Card key={day}>
              <CardContent className="space-y-3 p-4">
                <h2 className="border-b pb-2 text-sm font-semibold">{day}</h2>
                <div className="space-y-3">
                  {items.map((item) => (
                    <InterviewCard
                      key={item.id}
                      interview={item}
                      timeZone={user?.timezone}
                      onEdit={(selected) => {
                        setEditingInterview(selected);
                        setModalOpen(true);
                      }}
                      onDelete={setDeletingInterview}
                    />
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Upcoming Rounds ({upcoming.length})
            </h2>
            {upcoming.length === 0 ? (
              <p className="text-sm text-muted-foreground">No upcoming interviews scheduled.</p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {upcoming.map((item) => (
                  <InterviewCard
                    key={item.id}
                    interview={item}
                    timeZone={user?.timezone}
                    onEdit={(selected) => {
                      setEditingInterview(selected);
                      setModalOpen(true);
                    }}
                    onDelete={setDeletingInterview}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Past History ({past.length})
            </h2>
            {past.length === 0 ? (
              <p className="text-sm text-muted-foreground">No past interview rounds recorded.</p>
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {past.map((item) => (
                  <InterviewCard
                    key={item.id}
                    interview={item}
                    timeZone={user?.timezone}
                    onEdit={(selected) => {
                      setEditingInterview(selected);
                      setModalOpen(true);
                    }}
                    onDelete={setDeletingInterview}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {modalOpen && (
        <InterviewFormModal
          open={modalOpen}
          initialInterview={editingInterview}
          defaultApplicationId={applicationFilter}
          onClose={() => {
            setModalOpen(false);
            setEditingInterview(null);
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deletingInterview)}
        title="Delete interview round?"
        description={`Remove "${deletingInterview?.roundName}" and cancel its pending reminders?`}
        confirmLabel="Delete"
        destructive
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeletingInterview(null)}
        onConfirm={async () => {
          if (!deletingInterview) return;
          setActionError(null);
          try {
            await deleteMutation.mutateAsync(deletingInterview.id);
            setDeletingInterview(null);
          } catch (err) {
            setActionError(
              err instanceof ApiClientError ? err.message : 'Unable to delete interview.',
            );
            setDeletingInterview(null);
          }
        }}
      />
    </div>
  );
}
