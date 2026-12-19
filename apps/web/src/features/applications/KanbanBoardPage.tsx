import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import type { ApplicationListItem, ApplicationStatusSummary } from '@jobtrack/shared';
import { GripVertical, Plus, Table as TableIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApplicationsList, useApplicationStatuses } from '@/hooks/use-applications';
import { formatDaysInStatus } from '@/lib/date-utils';
import { ApplicationFormModal } from './ApplicationFormModal';
import { StatusUpdateDialog } from './StatusUpdateDialog';

function KanbanCardContent({ item }: { item: ApplicationListItem }) {
  return (
    <>
      <div className="flex items-start gap-2">
        <CompanyAvatar name={item.company.name} className="h-7 w-7 text-[11px]" />
        <div className="min-w-0 flex-1">
          <Link
            to={`/applications/${item.id}`}
            className="block truncate rounded-sm text-sm font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.jobTitle}
          </Link>
          <p className="truncate text-xs text-muted-foreground">{item.company.name}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">{item.priority}</Badge>
        <span>{formatDaysInStatus(item.statusChangedAt)}</span>
      </div>
    </>
  );
}

function KanbanCard({
  item,
  onChangeStatus,
}: {
  item: ApplicationListItem;
  onChangeStatus: (app: ApplicationListItem) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.id,
    data: { application: item },
  });

  return (
    <Card ref={setNodeRef} className={`space-y-2 p-3 ${isDragging ? 'opacity-40' : ''}`}>
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          {...listeners}
          {...attributes}
          aria-label={`Drag ${item.jobTitle} at ${item.company.name}`}
          className="mt-0.5 cursor-grab rounded-sm p-1 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1 space-y-2">
          <KanbanCardContent item={item} />
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-full text-xs sm:h-7"
        onClick={() => onChangeStatus(item)}
      >
        Move status
      </Button>
    </Card>
  );
}

function KanbanColumn({
  status,
  items,
  onChangeStatus,
}: {
  status: ApplicationStatusSummary;
  items: ApplicationListItem[];
  onChangeStatus: (app: ApplicationListItem) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id });

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[82vw] max-w-xs shrink-0 snap-center flex-col rounded-xl border bg-muted/30 p-3 sm:w-72 sm:max-w-none ${
        isOver ? 'ring-2 ring-ring' : ''
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: status.color }}
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold">{status.name}</h3>
        </div>
        <Badge variant="secondary">{items.length}</Badge>
      </div>
      <div className="flex-1 space-y-2.5">
        {items.map((item) => (
          <KanbanCard key={item.id} item={item} onChangeStatus={onChangeStatus} />
        ))}
        {items.length === 0 && (
          <p className="py-6 text-center text-xs text-muted-foreground">Drop applications here</p>
        )}
      </div>
    </div>
  );
}

export function KanbanBoardPage() {
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [activeDragItem, setActiveDragItem] = useState<ApplicationListItem | null>(null);
  const [pendingTransition, setPendingTransition] = useState<{
    app: ApplicationListItem;
    targetStatusId?: string;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );
  const { data: statusesRaw, isLoading: statusesLoading } = useApplicationStatuses();
  const statuses = Array.isArray(statusesRaw) ? statusesRaw : [];
  const appsQuery = useApplicationsList({ archiveState: 'active', limit: 100 });

  const items = appsQuery.data?.items ?? [];

  const handleDragStart = (event: DragStartEvent) => {
    const dragged = items.find((item) => item.id === event.active.id) ?? null;
    setActiveDragItem(dragged);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragItem(null);
    const { active, over } = event;
    if (!over) return;
    const app = items.find((item) => item.id === active.id);
    const targetStatusId = String(over.id);
    if (!app || app.currentStatus.id === targetStatusId) return;
    setPendingTransition({ app, targetStatusId });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Kanban Board</h2>
          <p className="text-sm text-muted-foreground">
            Drag cards across columns or move statuses to record permanent history.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <Link
            to="/applications"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border bg-card px-3 text-sm font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-9"
          >
            <TableIcon className="h-4 w-4" aria-hidden="true" />
            <span>Table View</span>
          </Link>
          <Button type="button" onClick={() => setAddModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Application</span>
          </Button>
        </div>
      </div>

      {statusesLoading || appsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : appsQuery.isError ? (
        <ErrorState
          message="Unable to load Kanban board."
          onRetry={() => void appsQuery.refetch()}
        />
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveDragItem(null)}
        >
          <div className="flex snap-x snap-mandatory gap-3.5 overflow-x-auto pb-4 sm:gap-4">
            {statuses
              .filter((st) => st.isActive)
              .map((status) => (
                <KanbanColumn
                  key={status.id}
                  status={status}
                  items={items.filter((a) => a.currentStatus.id === status.id)}
                  onChangeStatus={(app) => setPendingTransition({ app })}
                />
              ))}
          </div>
          <DragOverlay>
            {activeDragItem ? (
              <Card className="w-64 space-y-2 p-3 shadow-lg">
                <KanbanCardContent item={activeDragItem} />
              </Card>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <ApplicationFormModal open={addModalOpen} onClose={() => setAddModalOpen(false)} />

      {pendingTransition && (
        <StatusUpdateDialog
          open={Boolean(pendingTransition)}
          applicationId={pendingTransition.app.id}
          currentStatusId={pendingTransition.app.currentStatus.id}
          initialTargetStatusId={pendingTransition.targetStatusId}
          applicationTitle={`${pendingTransition.app.company.name} — ${pendingTransition.app.jobTitle}`}
          onClose={() => setPendingTransition(null)}
        />
      )}
    </div>
  );
}
