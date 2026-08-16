import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, EmptyState, Skeleton } from '@/components/ui';
import { PageHeader } from '@/components/layout/PageHeader';
import { useToast } from '@/hooks/useToast';
import { BoardColumn } from './components/BoardColumn';
import { BoardToolbar } from './components/BoardToolbar';
import { CreateTaskModal } from './components/CreateTaskModal';
import { TaskCardOverlay } from './components/TaskCard';
import { TaskDrawer } from './components/TaskDrawer';
import { CURRENT_SPRINT } from './sprints';
import { selectAssigneeById, taskMatchesFilters, useBoardStore } from './store';
import { useBoardData } from './useBoardData';
import { COLUMN_IDS, COLUMN_META, type ColumnId } from './types';

function isColumnId(value: string): value is ColumnId {
  return (COLUMN_IDS as readonly string[]).includes(value);
}


const boardCollisionDetection: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) return pointerHits;

  const intersections = rectIntersection(args);
  if (intersections.length > 0) return intersections;

  return closestCorners(args);
};

function BoardSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-busy="true">
      {COLUMN_IDS.map((columnId) => (
        <div key={columnId} className="rounded-card border border-border bg-canvas/60 p-3">
          <Skeleton className="h-3 w-24" />
          <div className="mt-4 flex flex-col gap-2">
            {Array.from({ length: 3 }, (_, index) => (
              <Skeleton key={index} className="h-24 w-full" />
            ))}
          </div>
        </div>
      ))}
      <span className="sr-only">Loading sprint board…</span>
    </div>
  );
}

export default function BoardPage() {
  const { isLoading, isError, refetch } = useBoardData();
  const { info, error: errorToast } = useToast();

  const tasks = useBoardStore((state) => state.tasks);
  const columnOrder = useBoardStore((state) => state.columnOrder);
  const filters = useBoardStore((state) => state.filters);
  const moveTask = useBoardStore((state) => state.moveTask);
  const undoLastMove = useBoardStore((state) => state.undoLastMove);
  const canUndo = useBoardStore((state) => state.lastMove !== null);

  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [createInColumn, setCreateInColumn] = useState<ColumnId | null>(null);

  // Identifies the current gesture so the several moves a cross-column drag
  // produces collapse into a single undo entry.
  const dragIdRef = useRef<string | null>(null);

  const sensors = useSensors(
    // A small activation distance keeps the card's own buttons clickable.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const visibleColumns = useMemo(() => {
    return COLUMN_IDS.map((columnId) => {
      const ids = columnOrder[columnId];
      const visible = ids.filter((id) => {
        const task = tasks[id];
        return task ? taskMatchesFilters(task, filters) : false;
      });

      return { columnId, visibleIds: visible, totalCount: ids.length };
    });
  }, [columnOrder, filters, tasks]);

  const isFiltered =
    filters.priority !== 'all' || filters.assigneeId !== 'all' || filters.query.trim().length > 0;

  const totals = useMemo(() => {
    const total = visibleColumns.reduce((sum, column) => sum + column.totalCount, 0);
    const visible = visibleColumns.reduce((sum, column) => sum + column.visibleIds.length, 0);
    return { total, visible };
  }, [visibleColumns]);

  const activeTask = activeTaskId ? tasks[activeTaskId] : undefined;
  const activeAssignee = useBoardStore((state) =>
    selectAssigneeById(state, activeTask?.assigneeId ?? null),
  );

  /** Resolves a drop target (`over`) into a column and insertion index. */
  const resolveTarget = useCallback(
    (overId: string): { columnId: ColumnId; index?: number } | null => {
      if (isColumnId(overId)) return { columnId: overId };

      const overTask = tasks[overId];
      if (!overTask) return null;

      return {
        columnId: overTask.columnId,
        index: columnOrder[overTask.columnId].indexOf(overId),
      };
    },
    [columnOrder, tasks],
  );

  const handleDragStart = useCallback((event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
    dragIdRef.current = `${String(event.active.id)}-${Date.now()}`;
  }, []);

  // Cross-column movement is applied during the drag so the placeholder appears
  // in the destination column; same-column reordering is left to drag end,
  // where dnd-kit's sortable strategy already animates the preview.
  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const taskId = String(active.id);
      const { tasks: latestTasks, columnOrder: latestOrder } = useBoardStore.getState();
      const task = latestTasks[taskId];
      if (!task) return;

      const overId = String(over.id);
      const target = isColumnId(overId)
        ? { columnId: overId, index: undefined as number | undefined }
        : (() => {
            const overTask = latestTasks[overId];
            if (!overTask) return null;
            return {
              columnId: overTask.columnId,
              index: latestOrder[overTask.columnId].indexOf(overId),
            };
          })();

      if (!target || target.columnId === task.columnId) return;

      moveTask({
        taskId,
        toColumnId: target.columnId,
        toIndex: target.index,
        dragId: dragIdRef.current ?? undefined,
      });
    },
    [moveTask],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveTaskId(null);

      if (!over) {
        dragIdRef.current = null;
        return;
      }

      const taskId = String(active.id);
      const target = resolveTarget(String(over.id));

      if (target) {
        moveTask({
          taskId,
          toColumnId: target.columnId,
          toIndex: target.index,
          dragId: dragIdRef.current ?? undefined,
        });
      }

      dragIdRef.current = null;
    },
    [moveTask, resolveTarget],
  );

  const handleUndo = useCallback(() => {
    const undone = undoLastMove();
    if (undone) info('Move undone', 'The task is back where it started.');
  }, [info, undoLastMove]);

  // Ctrl/⌘ + Z anywhere on the board, unless the user is typing.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;

      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;

      event.preventDefault();
      handleUndo();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo]);

  const announcements = useMemo<Announcements>(
    () => ({
      onDragStart: ({ active }) => {
        const task = useBoardStore.getState().tasks[String(active.id)];
        return task ? `Picked up ${task.reference}. Use arrow keys to move, space to drop.` : undefined;
      },
      onDragOver: ({ over }) => {
        if (!over) return undefined;
        const overId = String(over.id);
        const columnId = isColumnId(overId)
          ? overId
          : useBoardStore.getState().tasks[overId]?.columnId;
        return columnId ? `Now over ${COLUMN_META[columnId].title}.` : undefined;
      },
      onDragEnd: ({ active }) => {
        const task = useBoardStore.getState().tasks[String(active.id)];
        return task ? `Dropped ${task.reference} in ${COLUMN_META[task.columnId].title}.` : undefined;
      },
      onDragCancel: ({ active }) => `Cancelled moving ${String(active.id)}.`,
    }),
    [],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <PageHeader
        title="Sprint board"
        description={`${CURRENT_SPRINT.name} · ${totals.total} tasks · drag cards or use the handle with a keyboard`}
      />

      {isError ? (
        <EmptyState
          icon="alert"
          title="Could not load the sprint board"
          description="The task API did not respond. Your local changes are safe."
          action={
            <Button
              leftIcon="refresh"
              onClick={() => {
                void refetch().catch(() => errorToast('Retry failed', 'Still unable to reach the API.'));
              }}
            >
              Try again
            </Button>
          }
          className="rounded-card border border-border bg-surface"
        />
      ) : isLoading ? (
        <BoardSkeleton />
      ) : (
        <>
          <BoardToolbar
            canUndo={canUndo}
            onUndo={handleUndo}
            onCreateTask={() => setCreateInColumn('backlog')}
            visibleCount={totals.visible}
            totalCount={totals.total}
          />

          <DndContext
            sensors={sensors}
            collisionDetection={boardCollisionDetection}
            accessibility={{ announcements }}
            onDragStart={handleDragStart}
            onDragOver={handleDragOver}
            onDragEnd={handleDragEnd}
            onDragCancel={() => {
              setActiveTaskId(null);
              dragIdRef.current = null;
            }}
          >
            {/* Horizontal scroll below `sm` keeps all four columns reachable on
                a 375px viewport without shrinking cards into unreadability. */}
            <div className="scroll-thin -mx-4 flex min-h-[60vh] gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
              {visibleColumns.map(({ columnId, visibleIds, totalCount }) => (
                <BoardColumn
                  key={columnId}
                  columnId={columnId}
                  taskIds={visibleIds}
                  totalCount={totalCount}
                  isFiltered={isFiltered}
                  onOpenTask={setOpenTaskId}
                  onCreateTask={setCreateInColumn}
                />
              ))}
            </div>

            <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }}>
              {activeTask ? (
                <TaskCardOverlay
                  task={activeTask}
                  assigneeName={activeAssignee?.name ?? null}
                  assigneeAvatar={activeAssignee?.avatarUrl ?? null}
                />
              ) : null}
            </DragOverlay>
          </DndContext>
        </>
      )}

      <TaskDrawer taskId={openTaskId} onClose={() => setOpenTaskId(null)} />

      <CreateTaskModal
        open={createInColumn !== null}
        defaultColumnId={createInColumn ?? 'backlog'}
        onClose={() => setCreateInColumn(null)}
      />
    </div>
  );
}
