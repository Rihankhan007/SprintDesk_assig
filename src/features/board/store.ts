import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CURRENT_SPRINT } from './sprints';
import {
  COLUMN_IDS,
  type Assignee,
  type ColumnId,
  type MoveSnapshot,
  type MoveTaskPayload,
  type NewTaskInput,
  type Task,
  type TaskUpdate,
} from './types';

export interface BoardFilters {
  priority: 'all' | Task['priority'];
  assigneeId: 'all' | number;
  query: string;
}

interface BoardState {
  /** Normalised: cards are looked up by id, order lives in `columnOrder`. */
  tasks: Record<string, Task>;
  columnOrder: Record<ColumnId, string[]>;
  assignees: Assignee[];
  hydratedAt: string | null;
  /** Most recent drag, kept so it can be undone. */
  lastMove: MoveSnapshot | null;
  filters: BoardFilters;
}

interface BoardActions {
  hydrate: (snapshot: { tasks: Task[]; assignees: Assignee[] }, options?: { force?: boolean }) => void;
  addTask: (input: NewTaskInput) => Task;
  updateTask: (taskId: string, update: TaskUpdate) => void;
  deleteTask: (taskId: string) => void;
  moveTask: (payload: MoveTaskPayload) => void;
  undoLastMove: () => boolean;
  addComment: (taskId: string, body: string, author: string) => void;
  setFilters: (filters: Partial<BoardFilters>) => void;
  resetFilters: () => void;
  reset: () => void;
}

export type BoardStore = BoardState & BoardActions;

const emptyColumnOrder = (): Record<ColumnId, string[]> => ({
  backlog: [],
  in_progress: [],
  review: [],
  done: [],
});

export const defaultFilters: BoardFilters = { priority: 'all', assigneeId: 'all', query: '' };

const initialState: BoardState = {
  tasks: {},
  columnOrder: emptyColumnOrder(),
  assignees: [],
  hydratedAt: null,
  lastMove: null,
  filters: defaultFilters,
};

/**
 * Entering Done stamps a completion time (unless one is already present, so an
 * imported task keeps its historical date); leaving Done clears it. Analytics
 * reads `completedAt` exclusively, which keeps the charts honest when a task is
 * dragged back out of Done.
 */
function applyColumnTransition(task: Task, toColumnId: ColumnId, timestamp: string): Task {
  if (toColumnId === task.columnId) return { ...task, columnId: toColumnId };

  return {
    ...task,
    columnId: toColumnId,
    completedAt: toColumnId === 'done' ? (task.completedAt ?? timestamp) : null,
    updatedAt: timestamp,
  };
}

function insertAt(ids: string[], taskId: string, index?: number): string[] {
  const next = [...ids];
  const position = index === undefined ? next.length : Math.max(0, Math.min(index, next.length));
  next.splice(position, 0, taskId);
  return next;
}

let localTaskCounter = 0;

/**
 * Board state is the app's source of truth. TanStack Query owns the *fetch* of
 * the initial 30 tasks; the moment they land they are handed to this store,
 * which owns every subsequent mutation (drag, edit, create, delete). Two
 * consequences worth noting:
 *
 *  - a refetch never clobbers local edits, because `hydrate` is a no-op once
 *    the board has been hydrated;
 *  - the board survives a reload without a backend, because the whole
 *    normalised shape is persisted.
 */
export const useBoardStore = create<BoardStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      hydrate: (snapshot, options) => {
        if (get().hydratedAt && !options?.force) return;

        const tasks: Record<string, Task> = {};
        const columnOrder = emptyColumnOrder();

        for (const task of snapshot.tasks) {
          tasks[task.id] = task;
          columnOrder[task.columnId].push(task.id);
        }

        set({
          tasks,
          columnOrder,
          assignees: snapshot.assignees,
          hydratedAt: new Date().toISOString(),
          lastMove: null,
        });
      },

      addTask: (input) => {
        const timestamp = new Date().toISOString();
        const columnId = input.columnId ?? 'backlog';

        // Ids must not collide with the `task-<todoId>` namespace from the API.
        localTaskCounter += 1;
        const id = `local-${Date.now().toString(36)}-${localTaskCounter}`;

        const task: Task = {
          id,
          reference: `SPD-N${String(localTaskCounter).padStart(2, '0')}`,
          title: input.title.trim(),
          description: input.description?.trim() ?? '',
          columnId,
          priority: input.priority,
          assigneeId: input.assigneeId,
          dueDate: input.dueDate,
          storyPoints: input.storyPoints ?? 3,
          sprintId: CURRENT_SPRINT.id,
          createdAt: timestamp,
          updatedAt: timestamp,
          completedAt: columnId === 'done' ? timestamp : null,
          comments: [],
          origin: 'local',
        };

        set((state) => ({
          tasks: { ...state.tasks, [id]: task },
          // New work goes to the top of the column, where it is visible.
          columnOrder: { ...state.columnOrder, [columnId]: [id, ...state.columnOrder[columnId]] },
        }));

        return task;
      },

      updateTask: (taskId, update) => {
        const existing = get().tasks[taskId];
        if (!existing) return;

        const timestamp = new Date().toISOString();
        const movingColumn = update.columnId !== undefined && update.columnId !== existing.columnId;

        const updated: Task = {
          ...applyColumnTransition(
            { ...existing, ...update, columnId: existing.columnId },
            update.columnId ?? existing.columnId,
            timestamp,
          ),
          updatedAt: timestamp,
        };

        set((state) => {
          const columnOrder = { ...state.columnOrder };

          if (movingColumn) {
            columnOrder[existing.columnId] = columnOrder[existing.columnId].filter(
              (id) => id !== taskId,
            );
            columnOrder[updated.columnId] = [taskId, ...columnOrder[updated.columnId]];
          }

          return { tasks: { ...state.tasks, [taskId]: updated }, columnOrder };
        });
      },

      deleteTask: (taskId) => {
        set((state) => {
          if (!state.tasks[taskId]) return state;

          const { [taskId]: removed, ...tasks } = state.tasks;
          const columnOrder = { ...state.columnOrder };
          columnOrder[removed.columnId] = columnOrder[removed.columnId].filter(
            (id) => id !== taskId,
          );

          return {
            tasks,
            columnOrder,
            // A deleted task cannot be the target of an undo any more.
            lastMove: state.lastMove?.taskId === taskId ? null : state.lastMove,
          };
        });
      },

      moveTask: ({ taskId, toColumnId, toIndex, dragId }) => {
        const state = get();
        const task = state.tasks[taskId];
        if (!task) return;

        const fromColumnId = task.columnId;
        const fromIndex = state.columnOrder[fromColumnId].indexOf(taskId);
        if (fromIndex === -1) return;

        const withoutTask = state.columnOrder[fromColumnId].filter((id) => id !== taskId);
        const columnOrder = { ...state.columnOrder, [fromColumnId]: withoutTask };
        const destination = fromColumnId === toColumnId ? withoutTask : columnOrder[toColumnId];

        const nextOrder = insertAt(destination, taskId, toIndex);
        columnOrder[toColumnId] = nextOrder;

        const resolvedIndex = nextOrder.indexOf(taskId);
        if (fromColumnId === toColumnId && resolvedIndex === fromIndex) return;

        const timestamp = new Date().toISOString();

        // Collapse the intermediate moves of a single drag into one undo entry.
        const previous = state.lastMove;
        const isSameDrag =
          dragId !== undefined && previous?.dragId === dragId && previous.taskId === taskId;

        set({
          columnOrder,
          tasks: {
            ...state.tasks,
            [taskId]: applyColumnTransition(task, toColumnId, timestamp),
          },
          lastMove: {
            dragId,
            taskId,
            fromColumnId: isSameDrag ? previous.fromColumnId : fromColumnId,
            fromIndex: isSameDrag ? previous.fromIndex : fromIndex,
            toColumnId,
            toIndex: resolvedIndex,
            previousCompletedAt: isSameDrag ? previous.previousCompletedAt : task.completedAt,
          },
        });
      },

      undoLastMove: () => {
        const { lastMove, tasks } = get();
        if (!lastMove || !tasks[lastMove.taskId]) return false;

        const { taskId, fromColumnId, fromIndex, toColumnId, previousCompletedAt } = lastMove;

        set((state) => {
          const columnOrder = { ...state.columnOrder };
          columnOrder[toColumnId] = columnOrder[toColumnId].filter((id) => id !== taskId);

          const destination =
            fromColumnId === toColumnId ? columnOrder[toColumnId] : [...columnOrder[fromColumnId]];
          columnOrder[fromColumnId] = insertAt(destination, taskId, fromIndex);

          const task = state.tasks[taskId]!;

          return {
            columnOrder,
            tasks: {
              ...state.tasks,
              [taskId]: {
                ...task,
                columnId: fromColumnId,
                // Restore the exact prior value rather than recomputing it.
                completedAt: previousCompletedAt,
                updatedAt: new Date().toISOString(),
              },
            },
            lastMove: null,
          };
        });

        return true;
      },

      addComment: (taskId, body, author) => {
        const trimmed = body.trim();
        if (!trimmed) return;

        set((state) => {
          const task = state.tasks[taskId];
          if (!task) return state;

          const timestamp = new Date().toISOString();

          return {
            tasks: {
              ...state.tasks,
              [taskId]: {
                ...task,
                comments: [
                  ...task.comments,
                  { id: `${taskId}-c${task.comments.length + 1}`, author, body: trimmed, createdAt: timestamp },
                ],
                updatedAt: timestamp,
              },
            },
          };
        });
      },

      setFilters: (filters) => set((state) => ({ filters: { ...state.filters, ...filters } })),

      resetFilters: () => set({ filters: defaultFilters }),

      reset: () => set({ ...initialState, columnOrder: emptyColumnOrder(), filters: defaultFilters }),
    }),
    {
      name: 'sprintdesk.board',
      version: 1,
      // Filters and the undo snapshot are session-scoped; persisting them would
      // resurrect a stale UI state on the next visit.
      partialize: (state) => ({
        tasks: state.tasks,
        columnOrder: state.columnOrder,
        assignees: state.assignees,
        hydratedAt: state.hydratedAt,
      }),
      merge: (persisted, current) => {
        const incoming = (persisted ?? {}) as Partial<BoardState>;

        return {
          ...current,
          ...incoming,
          // Guard against a persisted payload written by an older shape.
          columnOrder: { ...emptyColumnOrder(), ...(incoming.columnOrder ?? {}) },
          filters: defaultFilters,
          lastMove: null,
        };
      },
    },
  ),
);

// ---------------------------------------------------------------------------
// Selectors
// ---------------------------------------------------------------------------

export function selectColumnTaskIds(state: BoardStore, columnId: ColumnId): string[] {
  return state.columnOrder[columnId];
}

export function selectTaskCount(state: BoardStore): number {
  return Object.keys(state.tasks).length;
}

/**
 * Flattens the normalised board into board-order task list.
 *
 * Deliberately *not* a hook selector: it allocates a new array on every call,
 * and Zustand compares selector results with `Object.is`, so subscribing to it
 * directly would re-render (and in React 18's `useSyncExternalStore`, loop)
 * forever. Components pass `tasks`/`columnOrder` — both stable references — into
 * a `useMemo` around this function instead.
 */
export function flattenBoard(
  tasks: Record<string, Task>,
  columnOrder: Record<ColumnId, string[]>,
): Task[] {
  return COLUMN_IDS.flatMap((columnId) =>
    (columnOrder[columnId] ?? [])
      .map((id) => tasks[id])
      .filter((task): task is Task => Boolean(task)),
  );
}

/** Convenience wrapper for non-reactive reads (`getState()`, tests). */
export function selectAllTasks(state: BoardStore): Task[] {
  return flattenBoard(state.tasks, state.columnOrder);
}

export function selectAssigneeById(state: BoardStore, assigneeId: number | null): Assignee | null {
  if (assigneeId === null) return null;
  return state.assignees.find((assignee) => assignee.id === assigneeId) ?? null;
}

/** True when any filter would hide at least some cards. */
export function selectHasActiveFilters(state: BoardStore): boolean {
  const { priority, assigneeId, query } = state.filters;
  return priority !== 'all' || assigneeId !== 'all' || query.trim().length > 0;
}

export function taskMatchesFilters(task: Task, filters: BoardFilters): boolean {
  if (filters.priority !== 'all' && task.priority !== filters.priority) return false;
  if (filters.assigneeId !== 'all' && task.assigneeId !== filters.assigneeId) return false;

  const query = filters.query.trim().toLowerCase();
  if (query.length === 0) return true;

  return (
    task.title.toLowerCase().includes(query) || task.reference.toLowerCase().includes(query)
  );
}
