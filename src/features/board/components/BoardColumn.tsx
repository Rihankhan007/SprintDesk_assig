import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { memo } from 'react';
import { IconButton } from '@/components/ui';
import { cn } from '@/lib/cn';
import { COLUMN_META, type ColumnId } from '../types';
import { TaskCard } from './TaskCard';

export interface BoardColumnProps {
  columnId: ColumnId;
  taskIds: string[];
  /** Total before filtering, so the count can show "3 of 8". */
  totalCount: number;
  isFiltered: boolean;
  onOpenTask: (taskId: string) => void;
  onCreateTask: (columnId: ColumnId) => void;
}

export const BoardColumn = memo(function BoardColumn({
  columnId,
  taskIds,
  totalCount,
  isFiltered,
  onOpenTask,
  onCreateTask,
}: BoardColumnProps) {
  const meta = COLUMN_META[columnId];

  // Column-level droppable so a card can be dropped into an empty column, where
  // there is no sortable item for `over` to resolve to.
  const { setNodeRef, isOver } = useDroppable({ id: columnId, data: { type: 'column', columnId } });

  return (
    <section
      aria-labelledby={`column-${columnId}-heading`}
      className="flex h-full min-h-0 w-[280px] shrink-0 flex-col rounded-card border border-border bg-canvas/60 sm:w-auto sm:min-w-0 sm:flex-1"
    >
      <header className="flex items-center gap-2 px-3 py-2.5">
        <span className={cn('h-2 w-2 rounded-full', meta.accent)} aria-hidden="true" />

        <h3 id={`column-${columnId}-heading`} className="text-sm font-semibold text-fg">
          {meta.title}
        </h3>

        <span
          className="rounded-full bg-surface px-2 py-0.5 text-xs font-medium text-fg-muted"
          // Counts update as cards move; announce politely rather than on focus.
          aria-live="polite"
        >
          <span className="sr-only">{meta.title} tasks: </span>
          {isFiltered ? `${taskIds.length} of ${totalCount}` : totalCount}
        </span>

        <IconButton
          icon="plus"
          label={`Add task to ${meta.title}`}
          size="sm"
          className="ml-auto h-7 w-7 text-sm"
          onClick={() => onCreateTask(columnId)}
        />
      </header>

      <div
        ref={setNodeRef}
        className={cn(
          'scroll-thin min-h-[120px] flex-1 overflow-y-auto rounded-b-card px-2 pb-2 transition-colors',
          isOver && 'bg-brand-50/70 ring-1 ring-inset ring-brand-500/40',
        )}
      >
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-2">
            {taskIds.map((taskId) => (
              <TaskCard key={taskId} taskId={taskId} onOpen={onOpenTask} />
            ))}
          </ul>
        </SortableContext>

        {taskIds.length === 0 ? (
          <p className="mt-2 rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-fg-subtle">
            {isFiltered && totalCount > 0 ? 'No matching tasks' : 'Drop tasks here'}
          </p>
        ) : null}
      </div>
    </section>
  );
});
