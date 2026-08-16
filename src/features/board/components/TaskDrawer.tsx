import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  ConfirmDialog,
  Drawer,
  Icon,
  Input,
  Select,
  Textarea,
  type SelectOption,
} from '@/components/ui';
import { useToast } from '@/hooks/useToast';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { useAuthStore } from '@/features/auth/store';
import { getSprint } from '../sprints';
import { selectAssigneeById, useBoardStore } from '../store';
import { COLUMN_IDS, COLUMN_META, PRIORITIES, PRIORITY_META, type ColumnId, type Priority } from '../types';

export interface TaskDrawerProps {
  taskId: string | null;
  onClose: () => void;
}

interface DraftState {
  title: string;
  description: string;
  priority: Priority;
  assigneeId: number | null;
  dueDate: string;
  storyPoints: number;
  columnId: ColumnId;
}

const STORY_POINT_OPTIONS: SelectOption<string>[] = [1, 2, 3, 5, 8, 13].map((points) => ({
  value: String(points),
  label: `${points} ${points === 1 ? 'point' : 'points'}`,
}));

const PRIORITY_OPTIONS: SelectOption<Priority>[] = PRIORITIES.map((priority) => ({
  value: priority,
  label: PRIORITY_META[priority].label,
  swatchClassName: PRIORITY_META[priority].swatch,
}));

const COLUMN_OPTIONS: SelectOption<ColumnId>[] = COLUMN_IDS.map((columnId) => ({
  value: columnId,
  label: COLUMN_META[columnId].title,
  swatchClassName: COLUMN_META[columnId].accent,
}));

/**
 * Task details panel. Edits are staged in local state and committed on save, so
 * an accidental keystroke does not mutate the board — and so a single "Save"
 * produces one store update rather than one per field.
 */
export function TaskDrawer({ taskId, onClose }: TaskDrawerProps) {
  const task = useBoardStore((state) => (taskId ? state.tasks[taskId] : undefined));
  const assignees = useBoardStore((state) => state.assignees);
  const assignee = useBoardStore((state) => selectAssigneeById(state, task?.assigneeId ?? null));
  const updateTask = useBoardStore((state) => state.updateTask);
  const deleteTask = useBoardStore((state) => state.deleteTask);
  const addComment = useBoardStore((state) => state.addComment);

  const currentUser = useAuthStore((state) => state.user);
  const { success, info } = useToast();

  const [draft, setDraft] = useState<DraftState | null>(null);
  const [comment, setComment] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [titleError, setTitleError] = useState<string | undefined>(undefined);

  // Seed the draft when a *different* task is opened. Keyed on the id rather
  // than the task object, because any store update to this task (adding a
  // comment, for instance) produces a new object and would otherwise wipe the
  // user's unsaved edits.
  const seededTaskId = useRef<string | null>(null);

  useEffect(() => {
    if (!task) {
      seededTaskId.current = null;
      setDraft(null);
      return;
    }

    if (seededTaskId.current === task.id) return;
    seededTaskId.current = task.id;

    setDraft({
      title: task.title,
      description: task.description,
      priority: task.priority,
      assigneeId: task.assigneeId,
      dueDate: task.dueDate,
      storyPoints: task.storyPoints,
      columnId: task.columnId,
    });
    setTitleError(undefined);
    setComment('');
  }, [task]);

  const assigneeOptions = useMemo<SelectOption<string>[]>(
    () => [
      { value: 'unassigned', label: 'Unassigned' },
      ...assignees.map((option) => ({
        value: String(option.id),
        label: option.name,
        description: option.role,
      })),
    ],
    [assignees],
  );

  const isDirty = useMemo(() => {
    if (!task || !draft) return false;

    return (
      draft.title !== task.title ||
      draft.description !== task.description ||
      draft.priority !== task.priority ||
      draft.assigneeId !== task.assigneeId ||
      draft.dueDate !== task.dueDate ||
      draft.storyPoints !== task.storyPoints ||
      draft.columnId !== task.columnId
    );
  }, [draft, task]);

  const handleSave = useCallback(() => {
    if (!task || !draft) return;

    if (draft.title.trim().length === 0) {
      setTitleError('A title is required.');
      return;
    }

    updateTask(task.id, {
      title: draft.title.trim(),
      description: draft.description.trim(),
      priority: draft.priority,
      assigneeId: draft.assigneeId,
      dueDate: draft.dueDate,
      storyPoints: draft.storyPoints,
      columnId: draft.columnId,
    });

    success('Task updated', `${task.reference} saved.`);
  }, [draft, success, task, updateTask]);

  const handleDelete = useCallback(() => {
    if (!task) return;

    deleteTask(task.id);
    setConfirmingDelete(false);
    onClose();
    info('Task deleted', `${task.reference} was removed from the board.`);
  }, [deleteTask, info, onClose, task]);

  const handleAddComment = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!task || comment.trim().length === 0) return;

      const author = currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : 'You';
      addComment(task.id, comment, author);
      setComment('');
    },
    [addComment, comment, currentUser, task],
  );

  if (!task || !draft) return null;

  const sprint = getSprint(task.sprintId);

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={task.title}
        subtitle={`${task.reference} · ${sprint?.name ?? 'Unscheduled'}`}
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" leftIcon="trash" onClick={() => setConfirmingDelete(true)}>
              Delete
            </Button>

            <div className="flex items-center gap-2">
              {isDirty ? (
                <span className="text-xs text-fg-subtle" role="status">
                  Unsaved changes
                </span>
              ) : null}
              <Button leftIcon="check" onClick={handleSave} disabled={!isDirty}>
                Save
              </Button>
            </div>
          </div>
        }
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={PRIORITY_META[task.priority].tone} icon="flag">
              {PRIORITY_META[task.priority].label}
            </Badge>
            <Badge tone={task.columnId === 'done' ? 'success' : 'neutral'}>
              {COLUMN_META[task.columnId].title}
            </Badge>
            {task.origin === 'local' ? <Badge tone="brand">Created in app</Badge> : null}
          </div>

          <Input
            label="Title"
            value={draft.title}
            error={titleError}
            required
            onChange={(event) => {
              setDraft({ ...draft, title: event.target.value });
              if (titleError) setTitleError(undefined);
            }}
          />

          <Textarea
            label="Description"
            rows={4}
            placeholder="Add acceptance criteria, links or implementation notes…"
            value={draft.description}
            onChange={(event) => setDraft({ ...draft, description: event.target.value })}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select<Priority>
              label="Priority"
              value={draft.priority}
              options={PRIORITY_OPTIONS}
              onChange={(priority) => setDraft({ ...draft, priority })}
            />

            <Select<ColumnId>
              label="Status"
              value={draft.columnId}
              options={COLUMN_OPTIONS}
              onChange={(columnId) => setDraft({ ...draft, columnId })}
            />

            <Select
              label="Assignee"
              value={draft.assigneeId === null ? 'unassigned' : String(draft.assigneeId)}
              options={assigneeOptions}
              onChange={(value) =>
                setDraft({ ...draft, assigneeId: value === 'unassigned' ? null : Number(value) })
              }
            />

            <Select
              label="Estimate"
              value={String(draft.storyPoints)}
              options={STORY_POINT_OPTIONS}
              onChange={(value) => setDraft({ ...draft, storyPoints: Number(value) })}
            />

            <Input
              label="Due date"
              type="date"
              value={draft.dueDate}
              onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })}
              containerClassName="sm:col-span-2"
            />
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-lg bg-canvas p-3 text-xs">
            <div>
              <dt className="text-fg-subtle">Assignee</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-fg">
                {assignee ? (
                  <>
                    <Avatar name={assignee.name} src={assignee.avatarUrl} size="xs" />
                    {assignee.name}
                  </>
                ) : (
                  'Unassigned'
                )}
              </dd>
            </div>
            <div>
              <dt className="text-fg-subtle">Created</dt>
              <dd className="mt-1 text-fg">{formatDateTime(task.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-fg-subtle">Last updated</dt>
              <dd className="mt-1 text-fg">{formatRelativeTime(task.updatedAt)}</dd>
            </div>
            <div>
              <dt className="text-fg-subtle">Completed</dt>
              <dd className="mt-1 text-fg">
                {task.completedAt ? formatDateTime(task.completedAt) : '—'}
              </dd>
            </div>
          </dl>

          <section aria-labelledby="task-comments-heading">
            <h3
              id="task-comments-heading"
              className="flex items-center gap-2 text-sm font-semibold text-fg"
            >
              <Icon name="comment" className="text-base text-fg-subtle" />
              Comments
              <span className="text-xs font-normal text-fg-subtle">({task.comments.length})</span>
            </h3>

            <ul className="mt-3 flex flex-col gap-3">
              {task.comments.map((entry) => (
                <li key={entry.id} className="flex gap-2.5">
                  <Avatar name={entry.author} size="xs" />
                  <div className="min-w-0 flex-1 rounded-lg bg-canvas px-3 py-2">
                    <p className="flex items-baseline gap-2 text-xs">
                      <span className="font-medium text-fg">{entry.author}</span>
                      <span className="text-fg-subtle">{formatRelativeTime(entry.createdAt)}</span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm text-fg-muted">{entry.body}</p>
                  </div>
                </li>
              ))}
            </ul>

            {task.comments.length === 0 ? (
              <p className="mt-2 text-xs text-fg-subtle">No comments yet.</p>
            ) : null}

            <form onSubmit={handleAddComment} className="mt-4 flex flex-col gap-2">
              <Textarea
                label="Add a comment"
                rows={2}
                placeholder="Leave an update for the team…"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={comment.trim().length === 0}>
                  Comment
                </Button>
              </div>
            </form>
          </section>
        </div>
      </Drawer>

      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this task?"
        description={`${task.reference} — "${task.title}" will be permanently removed from the board. This cannot be undone.`}
        confirmLabel="Delete task"
        onConfirm={handleDelete}
        onCancel={() => setConfirmingDelete(false)}
      />
    </>
  );
}
