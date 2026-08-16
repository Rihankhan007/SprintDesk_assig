export const COLUMN_IDS = ['backlog', 'in_progress', 'review', 'done'] as const;
export type ColumnId = (typeof COLUMN_IDS)[number];

export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface Assignee {
  id: number;
  name: string;
  email: string;
  role: string;
  avatarUrl: string | null;
}

export interface TaskComment {
  id: string;
  author: string;
  body: string;
  createdAt: string;
}

export interface Task {
  id: string;
  /** Human-facing key shown on the card, e.g. `SPD-014`. */
  reference: string;
  title: string;
  description: string;
  columnId: ColumnId;
  priority: Priority;
  assigneeId: number | null;
  /** ISO date (no time) — due dates are day-granular. */
  dueDate: string;
  storyPoints: number;
  sprintId: string;
  createdAt: string;
  updatedAt: string;
  /** Set when a task enters Done; cleared when it leaves. Drives trend charts. */
  completedAt: string | null;
  comments: TaskComment[];
  /** `api` tasks came from JSONPlaceholder, `local` ones were created in-app. */
  origin: 'api' | 'local';
}

export interface NewTaskInput {
  title: string;
  description?: string;
  priority: Priority;
  assigneeId: number | null;
  dueDate: string;
  storyPoints?: number;
  columnId?: ColumnId;
}

export type TaskUpdate = Partial<
  Pick<
    Task,
    'title' | 'description' | 'priority' | 'assigneeId' | 'dueDate' | 'storyPoints' | 'columnId'
  >
>;

export interface MoveTaskPayload {
  taskId: string;
  toColumnId: ColumnId;
  /** Insertion index within the destination column; appended when omitted. */
  toIndex?: number;
  /**
   * Identifies one continuous drag gesture. A cross-column drag emits several
   * moves as the pointer travels, and they collapse into a single undo entry
   * when they share a `dragId`.
   */
  dragId?: string;
}

/** Snapshot captured before a drag so the move can be reverted. */
export interface MoveSnapshot {
  taskId: string;
  fromColumnId: ColumnId;
  fromIndex: number;
  toColumnId: ColumnId;
  toIndex: number;
  previousCompletedAt: string | null;
  dragId?: string;
}

export const COLUMN_META: Record<ColumnId, { title: string; description: string; accent: string }> =
  {
    backlog: {
      title: 'Backlog',
      description: 'Not yet started',
      accent: 'bg-fg-subtle',
    },
    in_progress: {
      title: 'In Progress',
      description: 'Actively being worked on',
      accent: 'bg-info',
    },
    review: {
      title: 'Review',
      description: 'Awaiting code review',
      accent: 'bg-warning',
    },
    done: {
      title: 'Done',
      description: 'Shipped this sprint',
      accent: 'bg-success',
    },
  };

export const PRIORITY_META: Record<
  Priority,
  { label: string; tone: 'neutral' | 'info' | 'warning' | 'danger'; swatch: string; weight: number }
> = {
  low: { label: 'Low', tone: 'neutral', swatch: 'bg-fg-subtle', weight: 0 },
  medium: { label: 'Medium', tone: 'info', swatch: 'bg-info', weight: 1 },
  high: { label: 'High', tone: 'warning', swatch: 'bg-warning', weight: 2 },
  urgent: { label: 'Urgent', tone: 'danger', swatch: 'bg-danger', weight: 3 },
};
