import { describe, expect, it } from 'vitest';
import { addDays, SPRINTS, toIsoDate } from '@/features/board/sprints';
import type { Task } from '@/features/board/types';
import {
  buildAssigneeLoad,
  buildCompletionTrend,
  buildPriorityBreakdown,
  buildSprintSummary,
  buildSprintVelocity,
  buildStatusDistribution,
} from './selectors';

const today = new Date(`${toIsoDate(new Date())}T00:00:00.000Z`);

function makeTask(overrides: Partial<Task> & Pick<Task, 'id'>): Task {
  return {
    reference: overrides.id,
    title: `Task ${overrides.id}`,
    description: '',
    columnId: 'backlog',
    priority: 'medium',
    assigneeId: 1,
    dueDate: toIsoDate(addDays(today, 5)),
    storyPoints: 3,
    sprintId: SPRINTS[SPRINTS.length - 1]!.id,
    createdAt: addDays(today, -6).toISOString(),
    updatedAt: addDays(today, -6).toISOString(),
    completedAt: null,
    comments: [],
    origin: 'api',
    ...overrides,
  };
}

describe('analytics selectors', () => {
  describe('buildStatusDistribution', () => {
    it('counts tasks and story points per column, including empty ones', () => {
      const result = buildStatusDistribution([
        makeTask({ id: '1', columnId: 'backlog', storyPoints: 2 }),
        makeTask({ id: '2', columnId: 'backlog', storyPoints: 5 }),
        makeTask({ id: '3', columnId: 'done', storyPoints: 8 }),
      ]);

      expect(result).toEqual([
        { id: 'backlog', name: 'Backlog', value: 2, points: 7 },
        { id: 'in_progress', name: 'In Progress', value: 0, points: 0 },
        { id: 'review', name: 'Review', value: 0, points: 0 },
        { id: 'done', name: 'Done', value: 1, points: 8 },
      ]);
    });
  });

  describe('buildPriorityBreakdown', () => {
    it('groups priorities within each column', () => {
      const result = buildPriorityBreakdown([
        makeTask({ id: '1', columnId: 'review', priority: 'urgent' }),
        makeTask({ id: '2', columnId: 'review', priority: 'urgent' }),
        makeTask({ id: '3', columnId: 'review', priority: 'low' }),
      ]);

      const review = result.find((entry) => entry.column === 'Review');
      expect(review).toMatchObject({ urgent: 2, high: 0, medium: 0, low: 1 });
    });
  });

  describe('buildSprintVelocity', () => {
    it('separates committed from completed points and flags the current sprint', () => {
      const [firstSprint, , , currentSprint] = SPRINTS;

      const result = buildSprintVelocity([
        makeTask({ id: '1', sprintId: firstSprint!.id, storyPoints: 5, columnId: 'done', completedAt: addDays(today, -20).toISOString() }),
        makeTask({ id: '2', sprintId: firstSprint!.id, storyPoints: 3 }),
        makeTask({ id: '3', sprintId: currentSprint!.id, storyPoints: 8 }),
      ]);

      expect(result[0]).toMatchObject({ committed: 8, completed: 5, completedTasks: 1 });
      expect(result[result.length - 1]).toMatchObject({ committed: 8, completed: 0, isCurrent: true });
    });

    it('reports zeros rather than omitting a sprint with no work', () => {
      const result = buildSprintVelocity([]);

      expect(result).toHaveLength(SPRINTS.length);
      expect(result.every((entry) => entry.committed === 0 && entry.completed === 0)).toBe(true);
    });
  });

  describe('buildCompletionTrend', () => {
    it('emits one point per day and accumulates completions', () => {
      const result = buildCompletionTrend(
        [
          makeTask({ id: '1', columnId: 'done', completedAt: addDays(today, -2).toISOString() }),
          makeTask({ id: '2', columnId: 'done', completedAt: addDays(today, -2).toISOString() }),
          makeTask({ id: '3', columnId: 'done', completedAt: today.toISOString() }),
        ],
        7,
      );

      expect(result).toHaveLength(7);
      expect(result.map((entry) => entry.completed)).toEqual([0, 0, 0, 0, 2, 0, 1]);
      expect(result.map((entry) => entry.cumulative)).toEqual([0, 0, 0, 0, 2, 2, 3]);
    });

    it('starts the cumulative line above zero when work predates the window', () => {
      const result = buildCompletionTrend(
        [makeTask({ id: '1', columnId: 'done', completedAt: addDays(today, -40).toISOString() })],
        7,
      );

      expect(result[0]?.cumulative).toBe(1);
      expect(result[result.length - 1]?.cumulative).toBe(1);
    });

    it('ignores tasks that were moved back out of Done', () => {
      const result = buildCompletionTrend(
        [makeTask({ id: '1', columnId: 'in_progress', completedAt: null })],
        7,
      );

      expect(result.every((entry) => entry.completed === 0)).toBe(true);
    });
  });

  describe('buildSprintSummary', () => {
    it('derives completion, risk and cycle time', () => {
      const summary = buildSprintSummary([
        makeTask({
          id: '1',
          columnId: 'done',
          storyPoints: 5,
          createdAt: addDays(today, -10).toISOString(),
          completedAt: addDays(today, -6).toISOString(),
        }),
        makeTask({ id: '2', columnId: 'in_progress', storyPoints: 3, dueDate: toIsoDate(addDays(today, -1)) }),
        makeTask({ id: '3', columnId: 'review', storyPoints: 2, priority: 'urgent', dueDate: toIsoDate(addDays(today, 2)) }),
      ]);

      expect(summary).toMatchObject({
        total: 3,
        done: 1,
        inProgress: 1,
        blockedOrReview: 1,
        totalPoints: 10,
        completedPoints: 5,
        overdue: 1,
        dueSoon: 1,
        urgentOpen: 1,
      });
      expect(summary.completionRate).toBeCloseTo(33.33, 1);
      expect(summary.averageCycleTimeDays).toBeCloseTo(4, 1);
    });

    it('handles an empty board without dividing by zero', () => {
      const summary = buildSprintSummary([]);

      expect(summary.completionRate).toBe(0);
      expect(summary.averageCycleTimeDays).toBeNull();
    });
  });

  describe('buildAssigneeLoad', () => {
    it('splits open and completed work per person, busiest first', () => {
      const result = buildAssigneeLoad(
        [
          makeTask({ id: '1', assigneeId: 1 }),
          makeTask({ id: '2', assigneeId: 1, columnId: 'done' }),
          makeTask({ id: '3', assigneeId: 2 }),
          makeTask({ id: '4', assigneeId: null }),
        ],
        (id) => (id === null ? 'Unassigned' : `User ${id}`),
      );

      expect(result[0]).toMatchObject({ name: 'User 1', open: 1, done: 1 });
      expect(result.map((entry) => entry.name)).toContain('Unassigned');
    });
  });
});
