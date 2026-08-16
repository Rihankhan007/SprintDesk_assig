import { addDays, SPRINTS, toIsoDate, type Sprint } from '@/features/board/sprints';
import { COLUMN_IDS, COLUMN_META, PRIORITIES, PRIORITY_META, type Priority, type Task } from '@/features/board/types';
import { daysUntil } from '@/lib/format';

/**
 * Every figure on the Analytics page is computed here from the board's tasks —
 * nothing is hardcoded and nothing is fetched separately, so a drag on the board
 * is reflected in the charts on the next render.
 *
 * These are pure functions of `Task[]` rather than store selectors, which makes
 * them trivially unit-testable and reusable by the dashboard summary cards.
 */

export interface StatusDatum {
  id: string;
  name: string;
  value: number;
  points: number;
}

export function buildStatusDistribution(tasks: readonly Task[]): StatusDatum[] {
  return COLUMN_IDS.map((columnId) => {
    const inColumn = tasks.filter((task) => task.columnId === columnId);

    return {
      id: columnId,
      name: COLUMN_META[columnId].title,
      value: inColumn.length,
      points: inColumn.reduce((sum, task) => sum + task.storyPoints, 0),
    };
  });
}

export type PriorityBreakdownDatum = { column: string } & Record<Priority, number>;

export function buildPriorityBreakdown(tasks: readonly Task[]): PriorityBreakdownDatum[] {
  return COLUMN_IDS.map((columnId) => {
    const counts = Object.fromEntries(PRIORITIES.map((priority) => [priority, 0])) as Record<
      Priority,
      number
    >;

    for (const task of tasks) {
      if (task.columnId === columnId) counts[task.priority] += 1;
    }

    return { column: COLUMN_META[columnId].title, ...counts };
  });
}

export interface VelocityDatum {
  sprint: string;
  /** Story points of every task scheduled into the sprint. */
  committed: number;
  /** Story points of the sprint's tasks that reached Done. */
  completed: number;
  completedTasks: number;
  isCurrent: boolean;
}

export function buildSprintVelocity(tasks: readonly Task[]): VelocityDatum[] {
  return SPRINTS.map((sprint) => {
    const inSprint = tasks.filter((task) => task.sprintId === sprint.id);
    const done = inSprint.filter((task) => task.completedAt !== null);

    return {
      sprint: sprint.name.replace('Sprint ', 'S'),
      committed: inSprint.reduce((sum, task) => sum + task.storyPoints, 0),
      completed: done.reduce((sum, task) => sum + task.storyPoints, 0),
      completedTasks: done.length,
      isCurrent: sprint.isCurrent,
    };
  });
}

export interface TrendDatum {
  date: string;
  label: string;
  completed: number;
  cumulative: number;
}

/**
 * Daily and running-total completions over a trailing window, derived from
 * `completedAt`. Days with no activity are still emitted so the x-axis is
 * evenly spaced and the line does not lie about its slope.
 */
export function buildCompletionTrend(tasks: readonly Task[], days: number): TrendDatum[] {
  const today = new Date(`${toIsoDate(new Date())}T00:00:00.000Z`);
  const start = addDays(today, -(days - 1));
  const startIso = toIsoDate(start);

  const perDay = new Map<string, number>();
  for (const task of tasks) {
    if (!task.completedAt) continue;

    const day = task.completedAt.slice(0, 10);
    if (day < startIso) continue;

    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }

  // Work completed before the window starts the cumulative line above zero.
  let cumulative = tasks.filter(
    (task) => task.completedAt !== null && task.completedAt.slice(0, 10) < startIso,
  ).length;

  const formatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });

  return Array.from({ length: days }, (_, index) => {
    const date = addDays(start, index);
    const iso = toIsoDate(date);
    const completed = perDay.get(iso) ?? 0;
    cumulative += completed;

    return { date: iso, label: formatter.format(date), completed, cumulative };
  });
}

export interface AssigneeLoadDatum {
  assigneeId: number | null;
  name: string;
  open: number;
  done: number;
  points: number;
}

export function buildAssigneeLoad(
  tasks: readonly Task[],
  nameFor: (assigneeId: number | null) => string,
): AssigneeLoadDatum[] {
  const byAssignee = new Map<number | null, AssigneeLoadDatum>();

  for (const task of tasks) {
    const key = task.assigneeId;
    const entry =
      byAssignee.get(key) ??
      { assigneeId: key, name: nameFor(key), open: 0, done: 0, points: 0 };

    if (task.columnId === 'done') entry.done += 1;
    else entry.open += 1;
    entry.points += task.storyPoints;

    byAssignee.set(key, entry);
  }

  return [...byAssignee.values()].sort((a, b) => b.open + b.done - (a.open + a.done));
}

export interface SprintSummary {
  total: number;
  done: number;
  inProgress: number;
  blockedOrReview: number;
  completionRate: number;
  totalPoints: number;
  completedPoints: number;
  overdue: number;
  dueSoon: number;
  urgentOpen: number;
  /** Mean days from creation to completion, `null` when nothing is done yet. */
  averageCycleTimeDays: number | null;
}

export function buildSprintSummary(tasks: readonly Task[]): SprintSummary {
  let done = 0;
  let inProgress = 0;
  let blockedOrReview = 0;
  let totalPoints = 0;
  let completedPoints = 0;
  let overdue = 0;
  let dueSoon = 0;
  let urgentOpen = 0;
  let cycleTimeSum = 0;
  let cycleTimeCount = 0;

  for (const task of tasks) {
    totalPoints += task.storyPoints;

    if (task.columnId === 'done') {
      done += 1;
      completedPoints += task.storyPoints;

      if (task.completedAt) {
        const durationMs = new Date(task.completedAt).getTime() - new Date(task.createdAt).getTime();
        if (durationMs >= 0) {
          cycleTimeSum += durationMs / 86_400_000;
          cycleTimeCount += 1;
        }
      }
      continue;
    }

    if (task.columnId === 'in_progress') inProgress += 1;
    if (task.columnId === 'review') blockedOrReview += 1;
    if (task.priority === 'urgent') urgentOpen += 1;

    const remaining = daysUntil(task.dueDate);
    if (remaining < 0) overdue += 1;
    else if (remaining <= 3) dueSoon += 1;
  }

  return {
    total: tasks.length,
    done,
    inProgress,
    blockedOrReview,
    completionRate: tasks.length === 0 ? 0 : (done / tasks.length) * 100,
    totalPoints,
    completedPoints,
    overdue,
    dueSoon,
    urgentOpen,
    averageCycleTimeDays: cycleTimeCount === 0 ? null : cycleTimeSum / cycleTimeCount,
  };
}

export function priorityLabel(priority: Priority): string {
  return PRIORITY_META[priority].label;
}

export function currentSprint(): Sprint {
  return SPRINTS[SPRINTS.length - 1]!;
}
