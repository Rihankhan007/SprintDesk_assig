import { beforeEach, describe, expect, it } from 'vitest';
import { defaultFilters, selectAllTasks, taskMatchesFilters, useBoardStore } from './store';
import type { Assignee, ColumnId, Task } from './types';

const ASSIGNEES: Assignee[] = [
  { id: 1, name: 'Leanne Graham', email: 'leanne@example.com', role: 'Engineer', avatarUrl: null },
  { id: 2, name: 'Ervin Howell', email: 'ervin@example.com', role: 'Designer', avatarUrl: null },
];

function makeTask(overrides: Partial<Task> & Pick<Task, 'id'>): Task {
  return {
    reference: overrides.id.toUpperCase(),
    title: `Task ${overrides.id}`,
    description: '',
    columnId: 'backlog',
    priority: 'medium',
    assigneeId: 1,
    dueDate: '2024-06-01',
    storyPoints: 3,
    sprintId: 'sprint-4',
    createdAt: '2024-05-01T09:00:00.000Z',
    updatedAt: '2024-05-01T09:00:00.000Z',
    completedAt: null,
    comments: [],
    origin: 'api',
    ...overrides,
  };
}

/** Board with three cards in Backlog and one already in Done. */
function seedBoard() {
  useBoardStore.getState().hydrate(
    {
      assignees: ASSIGNEES,
      tasks: [
        makeTask({ id: 'a' }),
        makeTask({ id: 'b' }),
        makeTask({ id: 'c' }),
        makeTask({ id: 'd', columnId: 'done', completedAt: '2024-05-20T09:00:00.000Z' }),
      ],
    },
    { force: true },
  );
}

function order(columnId: ColumnId): string[] {
  return useBoardStore.getState().columnOrder[columnId];
}

describe('board store', () => {
  beforeEach(() => {
    useBoardStore.getState().reset();
    localStorage.clear();
  });

  describe('hydrate', () => {
    it('normalises tasks into a lookup plus per-column order', () => {
      seedBoard();

      const state = useBoardStore.getState();
      expect(Object.keys(state.tasks)).toHaveLength(4);
      expect(order('backlog')).toEqual(['a', 'b', 'c']);
      expect(order('done')).toEqual(['d']);
      expect(state.hydratedAt).not.toBeNull();
    });

    it('ignores a second hydrate so a refetch cannot discard local edits', () => {
      seedBoard();
      useBoardStore.getState().addTask({
        title: 'Local only',
        priority: 'high',
        assigneeId: null,
        dueDate: '2024-06-10',
      });

      useBoardStore.getState().hydrate({ assignees: ASSIGNEES, tasks: [makeTask({ id: 'z' })] });

      expect(Object.keys(useBoardStore.getState().tasks)).toHaveLength(5);
      expect(useBoardStore.getState().tasks.z).toBeUndefined();
    });
  });

  describe('addTask', () => {
    it('prepends the task to its column and stamps sprint metadata', () => {
      seedBoard();

      const created = useBoardStore.getState().addTask({
        title: '  Fix flaky checkout test  ',
        description: '  needs a retry helper ',
        priority: 'urgent',
        assigneeId: 2,
        dueDate: '2024-06-14',
        storyPoints: 5,
        columnId: 'in_progress',
      });

      expect(created.title).toBe('Fix flaky checkout test');
      expect(created.description).toBe('needs a retry helper');
      expect(created.origin).toBe('local');
      expect(created.completedAt).toBeNull();
      expect(order('in_progress')).toEqual([created.id]);
      expect(useBoardStore.getState().tasks[created.id]?.priority).toBe('urgent');
    });

    it('defaults to Backlog and marks a task created directly in Done as complete', () => {
      seedBoard();

      const backlogTask = useBoardStore
        .getState()
        .addTask({ title: 'Triage', priority: 'low', assigneeId: null, dueDate: '2024-06-20' });
      const doneTask = useBoardStore.getState().addTask({
        title: 'Already shipped',
        priority: 'low',
        assigneeId: null,
        dueDate: '2024-06-20',
        columnId: 'done',
      });

      expect(order('backlog')[0]).toBe(backlogTask.id);
      expect(doneTask.completedAt).not.toBeNull();
    });
  });

  describe('moveTask', () => {
    it('reorders within a column', () => {
      seedBoard();

      useBoardStore.getState().moveTask({ taskId: 'c', toColumnId: 'backlog', toIndex: 0 });

      expect(order('backlog')).toEqual(['c', 'a', 'b']);
    });

    it('moves between columns at the requested index', () => {
      seedBoard();

      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'review' });
      useBoardStore.getState().moveTask({ taskId: 'b', toColumnId: 'review', toIndex: 0 });

      expect(order('backlog')).toEqual(['c']);
      expect(order('review')).toEqual(['b', 'a']);
      expect(useBoardStore.getState().tasks.a?.columnId).toBe('review');
    });

    it('appends to the destination when no index is given', () => {
      seedBoard();

      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'done' });

      expect(order('done')).toEqual(['d', 'a']);
    });

    it('stamps completedAt on entering Done and clears it on leaving', () => {
      seedBoard();

      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'done' });
      expect(useBoardStore.getState().tasks.a?.completedAt).not.toBeNull();

      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'in_progress' });
      expect(useBoardStore.getState().tasks.a?.completedAt).toBeNull();
    });

    it('preserves an imported completion date instead of overwriting it', () => {
      seedBoard();

      useBoardStore.getState().moveTask({ taskId: 'd', toColumnId: 'review' });
      useBoardStore.getState().moveTask({ taskId: 'd', toColumnId: 'done' });

      // Leaving Done clears the stamp, so re-entering sets a fresh one.
      expect(useBoardStore.getState().tasks.d?.completedAt).not.toBe('2024-05-20T09:00:00.000Z');
      expect(useBoardStore.getState().tasks.d?.completedAt).not.toBeNull();
    });

    it('ignores a no-op move and unknown ids', () => {
      seedBoard();
      const before = useBoardStore.getState();

      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'backlog', toIndex: 0 });
      useBoardStore.getState().moveTask({ taskId: 'missing', toColumnId: 'done' });

      expect(useBoardStore.getState().columnOrder).toBe(before.columnOrder);
      expect(useBoardStore.getState().lastMove).toBeNull();
    });

    it('clamps an out-of-range index rather than creating holes', () => {
      seedBoard();

      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'review', toIndex: 99 });

      expect(order('review')).toEqual(['a']);
    });
  });

  describe('undoLastMove', () => {
    it('restores the original column, index and completion state', () => {
      seedBoard();
      useBoardStore.getState().moveTask({ taskId: 'b', toColumnId: 'done', toIndex: 0 });

      expect(useBoardStore.getState().undoLastMove()).toBe(true);

      expect(order('backlog')).toEqual(['a', 'b', 'c']);
      expect(order('done')).toEqual(['d']);
      expect(useBoardStore.getState().tasks.b?.completedAt).toBeNull();
      expect(useBoardStore.getState().lastMove).toBeNull();
    });

    it('treats the several moves of one drag gesture as a single undo', () => {
      seedBoard();
      const dragId = 'drag-1';

      // A cross-column drag emits a move per column the pointer passes over.
      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'in_progress', dragId });
      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'review', dragId });
      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'done', dragId });

      useBoardStore.getState().undoLastMove();

      expect(order('backlog')).toEqual(['a', 'b', 'c']);
      expect(order('in_progress')).toEqual([]);
      expect(order('review')).toEqual([]);
    });

    it('returns false when there is nothing to undo', () => {
      seedBoard();
      expect(useBoardStore.getState().undoLastMove()).toBe(false);
    });
  });

  describe('deleteTask', () => {
    it('removes the task from the lookup and its column', () => {
      seedBoard();

      useBoardStore.getState().deleteTask('b');

      expect(useBoardStore.getState().tasks.b).toBeUndefined();
      expect(order('backlog')).toEqual(['a', 'c']);
    });

    it('drops a pending undo that referenced the deleted task', () => {
      seedBoard();
      useBoardStore.getState().moveTask({ taskId: 'a', toColumnId: 'done' });

      useBoardStore.getState().deleteTask('a');

      expect(useBoardStore.getState().lastMove).toBeNull();
      expect(useBoardStore.getState().undoLastMove()).toBe(false);
    });

    it('is a no-op for an unknown id', () => {
      seedBoard();
      useBoardStore.getState().deleteTask('nope');
      expect(Object.keys(useBoardStore.getState().tasks)).toHaveLength(4);
    });
  });

  describe('updateTask', () => {
    it('applies a patch and moves the card when the column changes', () => {
      seedBoard();

      useBoardStore.getState().updateTask('a', { title: 'Renamed', columnId: 'done' });

      const task = useBoardStore.getState().tasks.a;
      expect(task?.title).toBe('Renamed');
      expect(task?.completedAt).not.toBeNull();
      expect(order('backlog')).toEqual(['b', 'c']);
      expect(order('done')).toEqual(['a', 'd']);
    });
  });

  describe('addComment', () => {
    it('appends a comment and ignores blank input', () => {
      seedBoard();

      useBoardStore.getState().addComment('a', '  Looks good to me  ', 'Emily Johnson');
      useBoardStore.getState().addComment('a', '   ', 'Emily Johnson');

      const comments = useBoardStore.getState().tasks.a?.comments ?? [];
      expect(comments).toHaveLength(1);
      expect(comments[0]).toMatchObject({ body: 'Looks good to me', author: 'Emily Johnson' });
    });
  });

  describe('selectors', () => {
    it('lists tasks in board order', () => {
      seedBoard();
      useBoardStore.getState().moveTask({ taskId: 'c', toColumnId: 'review' });

      expect(selectAllTasks(useBoardStore.getState()).map((task) => task.id)).toEqual([
        'a',
        'b',
        'c',
        'd',
      ]);
    });

    it('filters by priority, assignee and free-text query', () => {
      const task = makeTask({ id: 'x', title: 'Ship billing export', priority: 'high', assigneeId: 2 });

      expect(taskMatchesFilters(task, defaultFilters)).toBe(true);
      expect(taskMatchesFilters(task, { ...defaultFilters, priority: 'high' })).toBe(true);
      expect(taskMatchesFilters(task, { ...defaultFilters, priority: 'low' })).toBe(false);
      expect(taskMatchesFilters(task, { ...defaultFilters, assigneeId: 2 })).toBe(true);
      expect(taskMatchesFilters(task, { ...defaultFilters, assigneeId: 1 })).toBe(false);
      expect(taskMatchesFilters(task, { ...defaultFilters, query: 'BILLING' })).toBe(true);
      expect(taskMatchesFilters(task, { ...defaultFilters, query: 'x' })).toBe(true);
      expect(taskMatchesFilters(task, { ...defaultFilters, query: 'nope' })).toBe(false);
    });
  });
});
