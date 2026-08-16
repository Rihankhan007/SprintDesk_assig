import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge, Card, CardHeader, DataTable, Select, Skeleton, type DataTableColumn, type SelectOption } from '@/components/ui';
import { flattenBoard, useBoardStore } from '@/features/board/store';
import { useBoardData } from '@/features/board/useBoardData';
import { CURRENT_SPRINT, getSprint } from '@/features/board/sprints';
import { COLUMN_META, PRIORITY_META, type Task } from '@/features/board/types';
import { formatDate, formatPercent } from '@/lib/format';
import { ChartCard } from './components/ChartCard';
import { StatCard } from './components/StatCard';
import {
  CompletionTrendChart,
  PriorityChart,
  StatusChart,
  VelocityChart,
} from './components/charts';
import {
  buildCompletionTrend,
  buildPriorityBreakdown,
  buildSprintSummary,
  buildSprintVelocity,
  buildStatusDistribution,
} from './selectors';

const RANGE_OPTIONS: SelectOption<string>[] = [
  { value: '14', label: 'Last 14 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '60', label: 'Last 60 days' },
];

function AnalyticsSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-72 w-full" />
        ))}
      </div>
      <span className="sr-only">Loading sprint analytics…</span>
    </div>
  );
}

export default function AnalyticsPage() {
  const { isLoading } = useBoardData();
  const [trendDays, setTrendDays] = useState('30');

  // Reading the whole board and deriving here (rather than storing aggregates)
  // means the charts can never drift out of sync with the board.
  const taskMap = useBoardStore((state) => state.tasks);
  const columnOrder = useBoardStore((state) => state.columnOrder);
  const assignees = useBoardStore((state) => state.assignees);

  const tasks = useMemo(() => flattenBoard(taskMap, columnOrder), [columnOrder, taskMap]);

  const summary = useMemo(() => buildSprintSummary(tasks), [tasks]);
  const velocity = useMemo(() => buildSprintVelocity(tasks), [tasks]);
  const status = useMemo(() => buildStatusDistribution(tasks), [tasks]);
  const priority = useMemo(() => buildPriorityBreakdown(tasks), [tasks]);
  const trend = useMemo(() => buildCompletionTrend(tasks, Number(trendDays)), [tasks, trendDays]);

  const assigneeName = (assigneeId: number | null) =>
    assignees.find((assignee) => assignee.id === assigneeId)?.name ?? 'Unassigned';

  const columns = useMemo<DataTableColumn<Task>[]>(
    () => [
      {
        id: 'reference',
        header: 'Key',
        cell: (task) => <span className="font-mono text-xs text-fg-muted">{task.reference}</span>,
        sortValue: (task) => task.reference,
      },
      {
        id: 'title',
        header: 'Task',
        cell: (task) => (
          <span className="line-clamp-1 max-w-[22ch] font-medium sm:max-w-[40ch]">{task.title}</span>
        ),
        sortValue: (task) => task.title,
      },
      {
        id: 'status',
        header: 'Status',
        cell: (task) => (
          <Badge tone={task.columnId === 'done' ? 'success' : 'neutral'}>
            {COLUMN_META[task.columnId].title}
          </Badge>
        ),
        sortValue: (task) => COLUMN_META[task.columnId].title,
      },
      {
        id: 'priority',
        header: 'Priority',
        cell: (task) => (
          <Badge tone={PRIORITY_META[task.priority].tone}>{PRIORITY_META[task.priority].label}</Badge>
        ),
        sortValue: (task) => PRIORITY_META[task.priority].weight,
        hideBelow: 'sm',
      },
      {
        id: 'assignee',
        header: 'Assignee',
        cell: (task) => <span className="text-fg-muted">{assigneeName(task.assigneeId)}</span>,
        sortValue: (task) => assigneeName(task.assigneeId),
        hideBelow: 'md',
      },
      {
        id: 'points',
        header: 'Pts',
        align: 'right',
        cell: (task) => task.storyPoints,
        sortValue: (task) => task.storyPoints,
        hideBelow: 'sm',
      },
      {
        id: 'due',
        header: 'Due',
        cell: (task) => <span className="text-fg-muted">{formatDate(task.dueDate)}</span>,
        sortValue: (task) => task.dueDate,
        hideBelow: 'lg',
      },
      {
        id: 'sprint',
        header: 'Sprint',
        cell: (task) => getSprint(task.sprintId)?.name ?? '—',
        sortValue: (task) => task.sprintId,
        hideBelow: 'lg',
      },
    ],
    // `assignees` is the only external input to the cell renderers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assignees],
  );

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Analytics" description="Sprint health derived from live board data." />
        <AnalyticsSkeleton />
      </div>
    );
  }

  const latestVelocity = velocity[velocity.length - 1];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Analytics"
        description={`${CURRENT_SPRINT.name} · every figure is derived from the ${summary.total} tasks on your board.`}
      />

      <section aria-label="Sprint summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon="circleCheck"
          tone="success"
          label="Completion rate"
          value={formatPercent(summary.completionRate)}
          hint={`${summary.done} of ${summary.total} tasks done`}
          progress={summary.completionRate}
        />
        <StatCard
          icon="trendUp"
          tone="brand"
          label="Points completed"
          value={`${summary.completedPoints}/${summary.totalPoints}`}
          hint={
            latestVelocity
              ? `${latestVelocity.completed} pts in ${CURRENT_SPRINT.name}`
              : 'No sprint data'
          }
        />
        <StatCard
          icon="clock"
          tone="info"
          label="Avg cycle time"
          value={
            summary.averageCycleTimeDays === null
              ? '—'
              : `${summary.averageCycleTimeDays.toFixed(1)}d`
          }
          hint="Created → done, completed tasks only"
        />
        <StatCard
          icon="alert"
          tone={summary.overdue > 0 ? 'danger' : 'warning'}
          label="At risk"
          value={String(summary.overdue + summary.dueSoon)}
          hint={`${summary.overdue} overdue · ${summary.dueSoon} due soon`}
        />
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <ChartCard
          title="Sprint velocity"
          description="Story points committed vs completed per sprint"
          exportFileName="sprintdesk-velocity"
          isEmpty={velocity.every((entry) => entry.committed === 0)}
          summary={velocity
            .map(
              (entry) =>
                `${entry.sprint}: ${entry.completed} of ${entry.committed} points completed across ${entry.completedTasks} tasks`,
            )
            .join('. ')}
        >
          <VelocityChart data={velocity} />
        </ChartCard>

        <ChartCard
          title="Task status"
          description="How the sprint is distributed across board columns"
          exportFileName="sprintdesk-status"
          isEmpty={summary.total === 0}
          summary={status.map((entry) => `${entry.name}: ${entry.value} tasks`).join('. ')}
        >
          <StatusChart data={status} />
        </ChartCard>

        <ChartCard
          title="Priority breakdown"
          description="Priority mix within each column"
          exportFileName="sprintdesk-priority"
          isEmpty={summary.total === 0}
          summary={priority
            .map(
              (entry) =>
                `${entry.column}: ${entry.urgent} urgent, ${entry.high} high, ${entry.medium} medium, ${entry.low} low`,
            )
            .join('. ')}
        >
          <PriorityChart data={priority} />
        </ChartCard>

        <ChartCard
          title="Completion trend"
          description="Tasks completed per day and cumulatively"
          exportFileName="sprintdesk-completion-trend"
          isEmpty={trend.every((entry) => entry.completed === 0)}
          summary={`${trend.reduce((sum, entry) => sum + entry.completed, 0)} tasks completed over the last ${trendDays} days, ending at ${
            trend[trend.length - 1]?.cumulative ?? 0
          } in total.`}
          actions={
            <Select
              label="Date range"
              hideLabel
              value={trendDays}
              options={RANGE_OPTIONS}
              onChange={setTrendDays}
              className="h-8 text-xs"
              containerClassName="w-36"
            />
          }
        >
          <CompletionTrendChart data={trend} />
        </ChartCard>
      </div>

      <Card>
        <CardHeader
          title="All sprint tasks"
          description="Sortable view of the same data that drives the charts"
          as="h2"
        />
        <DataTable
          caption="All tasks on the sprint board with status, priority, assignee, estimate and due date"
          columns={columns}
          data={tasks}
          getRowId={(task) => task.id}
          pageSize={10}
          initialSort={{ columnId: 'priority', direction: 'desc' }}
          emptyState={{
            title: 'No tasks on the board',
            description: 'Create a task on the sprint board to populate analytics.',
          }}
        />
      </Card>
    </div>
  );
}
