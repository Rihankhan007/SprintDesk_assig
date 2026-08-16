import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { ThemeModePicker } from '@/components/layout/ThemeToggle';
import {
  Avatar,
  Badge,
  buttonStyles,
  Card,
  CardHeader,
  EmptyState,
  Icon,
  Skeleton,
} from '@/components/ui';
import { StatCard } from '@/features/analytics/components/StatCard';
import {
  buildAssigneeLoad,
  buildSprintSummary,
  buildStatusDistribution,
} from '@/features/analytics/selectors';
import { useAuthStore } from '@/features/auth/store';
import { CURRENT_SPRINT } from '@/features/board/sprints';
import { flattenBoard, useBoardStore } from '@/features/board/store';
import { useBoardData } from '@/features/board/useBoardData';
import { COLUMN_META, PRIORITY_META, type ColumnId } from '@/features/board/types';
import { cn } from '@/lib/cn';
import { daysUntil, formatDate, formatDueDate, formatPercent } from '@/lib/format';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { isLoading } = useBoardData();
  const user = useAuthStore((state) => state.user);

  const taskMap = useBoardStore((state) => state.tasks);
  const columnOrder = useBoardStore((state) => state.columnOrder);
  const assignees = useBoardStore((state) => state.assignees);

  const tasks = useMemo(() => flattenBoard(taskMap, columnOrder), [columnOrder, taskMap]);

  const summary = useMemo(() => buildSprintSummary(tasks), [tasks]);
  const status = useMemo(() => buildStatusDistribution(tasks), [tasks]);

  const load = useMemo(
    () =>
      buildAssigneeLoad(
        tasks,
        (assigneeId) => assignees.find((a) => a.id === assigneeId)?.name ?? 'Unassigned',
      ).slice(0, 5),
    [assignees, tasks],
  );

  /** Open work, soonest deadline first — the "what should I do next" list. */
  const upcoming = useMemo(
    () =>
      tasks
        .filter((task) => task.columnId !== 'done')
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate))
        .slice(0, 6),
    [tasks],
  );

  const sprintDaysLeft = daysUntil(CURRENT_SPRINT.endDate);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <PageHeader title="Dashboard" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
        <span className="sr-only">Loading dashboard…</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={`${greeting()}${user ? `, ${user.firstName}` : ''}`}
        description={`${CURRENT_SPRINT.name} ends ${formatDate(CURRENT_SPRINT.endDate)} · ${
          sprintDaysLeft >= 0 ? `${sprintDaysLeft} days left` : 'sprint closed'
        }`}
        actions={
          <>
            <Link to="/analytics" className={buttonStyles({ variant: 'outline' })}>
              <Icon name="analytics" className="text-[1.15em]" />
              View analytics
            </Link>
            <Link to="/board" className={buttonStyles()}>
              <Icon name="board" className="text-[1.15em]" />
              Open board
            </Link>
          </>
        }
      />

      <section aria-label="Sprint metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon="layers"
          label="Sprint scope"
          value={String(summary.total)}
          hint={`${summary.totalPoints} story points`}
        />
        <StatCard
          icon="circleCheck"
          tone="success"
          label="Completed"
          value={formatPercent(summary.completionRate)}
          hint={`${summary.done} tasks · ${summary.completedPoints} pts`}
          progress={summary.completionRate}
        />
        <StatCard
          icon="clock"
          tone="info"
          label="In flight"
          value={String(summary.inProgress + summary.blockedOrReview)}
          hint={`${summary.inProgress} in progress · ${summary.blockedOrReview} in review`}
        />
        <StatCard
          icon="alert"
          tone={summary.overdue > 0 ? 'danger' : 'warning'}
          label="Needs attention"
          value={String(summary.overdue + summary.urgentOpen)}
          hint={`${summary.overdue} overdue · ${summary.urgentOpen} urgent open`}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Up next"
            description="Open tasks with the nearest due dates"
            as="h2"
            actions={
              <Link to="/board" className={buttonStyles({ variant: 'ghost', size: 'sm' })}>
                Board
                <Icon name="chevronRight" className="text-[1.15em]" />
              </Link>
            }
          />

          {upcoming.length === 0 ? (
            <EmptyState
              icon="circleCheck"
              title="Everything is done"
              description="No open tasks remain in this sprint. Add new work from the board."
            />
          ) : (
            <ul className="divide-y divide-border">
              {upcoming.map((task) => {
                const due = formatDueDate(task.dueDate);
                const assignee = assignees.find((entry) => entry.id === task.assigneeId);

                return (
                  <li key={task.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <span
                      className={cn(
                        'h-2 w-2 shrink-0 rounded-full',
                        COLUMN_META[task.columnId].accent,
                      )}
                      aria-hidden="true"
                    />

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{task.title}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-xs text-fg-subtle">
                        <span className="font-mono">{task.reference}</span>
                        <span>·</span>
                        <span>{COLUMN_META[task.columnId].title}</span>
                      </p>
                    </div>

                    <Badge tone={PRIORITY_META[task.priority].tone}>
                      {PRIORITY_META[task.priority].label}
                    </Badge>

                    <span
                      className={cn(
                        'hidden w-24 text-right text-xs sm:block',
                        due.isOverdue ? 'font-medium text-danger' : 'text-fg-muted',
                      )}
                    >
                      {due.label}
                    </span>

                    {assignee ? (
                      <Avatar name={assignee.name} src={assignee.avatarUrl} size="xs" />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader title="Column breakdown" as="h2" />
            <ul className="flex flex-col gap-2 px-4 pb-4 sm:px-5">
              {status.map((entry) => {
                const share = summary.total === 0 ? 0 : (entry.value / summary.total) * 100;

                return (
                  <li key={entry.id}>
                    <p className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-fg">{entry.name}</span>
                      <span className="text-fg-subtle">
                        {entry.value} · {entry.points} pts
                      </span>
                    </p>
                    <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-canvas">
                      <span
                        className={cn(
                          'block h-full rounded-full transition-[width] duration-500',
                          COLUMN_META[entry.id as ColumnId].accent,
                        )}
                        style={{ width: `${share}%` }}
                      />
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card>
            <CardHeader title="Team load" description="Open vs completed per person" as="h2" />
            <ul className="flex flex-col gap-2.5 px-4 pb-4 sm:px-5">
              {load.map((entry) => (
                <li key={String(entry.assigneeId)} className="flex items-center gap-2.5">
                  <Avatar name={entry.name} size="xs" />
                  <span className="min-w-0 flex-1 truncate text-xs text-fg">{entry.name}</span>
                  <span className="text-xs text-fg-subtle">
                    {entry.open} open · {entry.done} done
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-fg">
              <Icon name="sun" className="text-base text-fg-subtle" />
              Appearance
            </p>
            <p className="mt-1 text-xs text-fg-muted">
              Applied before first paint, so there is no flash on reload.
            </p>
            <div className="mt-3">
              <ThemeModePicker />
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
