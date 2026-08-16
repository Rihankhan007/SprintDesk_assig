import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { memo } from 'react';
import { Avatar, Badge, Icon } from '@/components/ui';
import { cn } from '@/lib/cn';
import { formatDueDate } from '@/lib/format';
import { selectAssigneeById, useBoardStore } from '../store';
import { PRIORITY_META, type Task } from '../types';

interface TaskCardBodyProps {
  task: Task;
  assigneeName: string | null;
  assigneeAvatar: string | null;
  /** Drag handle wiring; omitted for the drag overlay copy. */
  handle?: React.ReactNode;
  onOpen?: () => void;
  className?: string;
}

/**
 * Presentational card. Split from the sortable wrapper so the `DragOverlay`
 * can render an identical, non-interactive copy without duplicating markup.
 */
const TaskCardBody = memo(function TaskCardBody({
  task,
  assigneeName,
  assigneeAvatar,
  handle,
  onOpen,
  className,
}: TaskCardBodyProps) {
  const priority = PRIORITY_META[task.priority];
  const due = formatDueDate(task.dueDate);
  const isDone = task.columnId === 'done';

  return (
    <article
      className={cn(
        'group rounded-card border border-border bg-surface p-3 shadow-card transition-shadow',
        'focus-within:ring-2 focus-within:ring-brand-500 focus-within:ring-offset-1 focus-within:ring-offset-canvas',
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] font-medium text-fg-subtle">{task.reference}</span>
        <Badge tone={priority.tone} className="ml-auto">
          {priority.label}
        </Badge>
        {handle}
      </div>

      {onOpen ? (
        <button
          type="button"
          onClick={onOpen}
          className="mt-2 block w-full rounded text-left text-sm font-medium leading-snug text-fg hover:text-brand-600"
        >
          <span className={cn('line-clamp-3', isDone && 'line-through decoration-fg-subtle')}>
            {task.title}
          </span>
        </button>
      ) : (
        <p className="mt-2 line-clamp-3 text-sm font-medium leading-snug text-fg">{task.title}</p>
      )}

      <div className="mt-3 flex items-center gap-2">
        {assigneeName ? (
          <span className="flex min-w-0 items-center gap-1.5" title={assigneeName}>
            <Avatar name={assigneeName} src={assigneeAvatar} size="xs" />
            <span className="truncate text-xs text-fg-muted">{assigneeName.split(' ')[0]}</span>
          </span>
        ) : (
          <span className="text-xs text-fg-subtle">Unassigned</span>
        )}

        <span className="ml-auto flex items-center gap-2.5 text-xs text-fg-subtle">
          {task.comments.length > 0 ? (
            <span
              className="flex items-center gap-1"
              title={`${task.comments.length} comment${task.comments.length === 1 ? '' : 's'}`}
            >
              <Icon name="comment" className="text-[13px]" />
              {task.comments.length}
            </span>
          ) : null}

          <span
            className="flex h-5 min-w-5 items-center justify-center rounded bg-canvas px-1 font-medium text-fg-muted"
            title={`${task.storyPoints} story points`}
          >
            {task.storyPoints}
          </span>
        </span>
      </div>

      <p
        className={cn(
          'mt-2 flex items-center gap-1 text-[11px]',
          isDone
            ? 'text-fg-subtle'
            : due.isOverdue
              ? 'font-medium text-danger'
              : due.isDueSoon
                ? 'text-warning'
                : 'text-fg-subtle',
        )}
      >
        <Icon name="calendar" className="text-[13px]" />
        {isDone ? 'Completed' : due.label}
      </p>
    </article>
  );
});

export interface TaskCardProps {
  taskId: string;
  onOpen: (taskId: string) => void;
}

/**
 * Subscribes to a single task by id. Because the store is normalised, editing
 * one card re-renders that card only — not the 30-card board.
 */
export const TaskCard = memo(function TaskCard({ taskId, onOpen }: TaskCardProps) {
  const task = useBoardStore((state) => state.tasks[taskId]);
  const assignee = useBoardStore((state) => selectAssigneeById(state, task?.assigneeId ?? null));

  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({
      id: taskId,
      data: { type: 'task', columnId: task?.columnId },
    });

  if (!task) return null;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // The original stays in place at reduced opacity while the overlay follows
      // the pointer, which keeps the list height stable during a drag.
      className={cn('list-none', isDragging && 'opacity-40')}
    >
      <TaskCardBody
        task={task}
        assigneeName={assignee?.name ?? null}
        assigneeAvatar={assignee?.avatarUrl ?? null}
        onOpen={() => onOpen(taskId)}
        handle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            // dnd-kit supplies keyboard handlers here, making the drag operable
            // with Space/arrow keys, not just a pointer.
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${task.reference}: ${task.title}`}
            className="-mr-1 flex h-6 w-6 cursor-grab items-center justify-center rounded text-fg-subtle transition-colors hover:bg-canvas hover:text-fg active:cursor-grabbing"
          >
            <Icon name="drag" className="text-base" />
          </button>
        }
      />
    </li>
  );
});

/** Static copy rendered inside `DragOverlay`. */
export function TaskCardOverlay({
  task,
  assigneeName,
  assigneeAvatar,
}: {
  task: Task;
  assigneeName: string | null;
  assigneeAvatar: string | null;
}) {
  return (
    <TaskCardBody
      task={task}
      assigneeName={assigneeName}
      assigneeAvatar={assigneeAvatar}
      className="rotate-1 cursor-grabbing shadow-popover ring-2 ring-brand-500"
    />
  );
}
