import { memo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PRIORITIES, PRIORITY_META, type ColumnId } from '@/features/board/types';
import { useChartTheme } from '../chartTheme';
import type {
  PriorityBreakdownDatum,
  StatusDatum,
  TrendDatum,
  VelocityDatum,
} from '../selectors';
import { ChartTooltip } from './ChartTooltip';

/** Shared axis/grid props so all four charts line up visually. */
function useAxisProps() {
  const theme = useChartTheme();

  return {
    theme,
    axis: {
      stroke: theme.axis,
      tick: { fill: theme.text, fontSize: 11 },
      tickLine: false,
    },
  } as const;
}

const CHART_HEIGHT = 260;
const ANIMATION_MS = 700;

export const VelocityChart = memo(function VelocityChart({ data }: { data: VelocityDatum[] }) {
  const { theme, axis } = useAxisProps();

  return (
    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
      {/* Composed rather than a plain BarChart: the tasks-done series is a line
          overlaid on the committed/completed bars. */}
      <ComposedChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={theme.grid} vertical={false} />
        <XAxis dataKey="sprint" {...axis} />
        <YAxis {...axis} width={44} allowDecimals={false} />

        <Tooltip
          cursor={{ fill: theme.grid, fillOpacity: 0.4 }}
          content={
            <ChartTooltip
              formatter={(value, name) => `${value} ${name === 'Tasks done' ? 'tasks' : 'pts'}`}
            />
          }
        />
        <Legend
          wrapperStyle={{ fontSize: 11, color: theme.text, paddingTop: 8 }}
          iconType="circle"
          iconSize={8}
        />

        <Bar
          dataKey="committed"
          name="Committed"
          fill={theme.series.committed}
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
          animationDuration={ANIMATION_MS}
        />
        <Bar
          dataKey="completed"
          name="Completed"
          fill={theme.series.completed}
          radius={[4, 4, 0, 0]}
          maxBarSize={28}
          animationDuration={ANIMATION_MS}
        />
        <Line
          type="monotone"
          dataKey="completedTasks"
          name="Tasks done"
          stroke={theme.columns.done}
          strokeWidth={2}
          dot={{ r: 3 }}
          animationDuration={ANIMATION_MS}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
});

export const StatusChart = memo(function StatusChart({ data }: { data: StatusDatum[] }) {
  const theme = useChartTheme();
  const total = data.reduce((sum, entry) => sum + entry.value, 0);

  return (
    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
      <PieChart>
        <Tooltip
          content={
            <ChartTooltip
              formatter={(value) =>
                `${value} task${value === 1 ? '' : 's'}${
                  total > 0 ? ` · ${Math.round((value / total) * 100)}%` : ''
                }`
              }
            />
          }
        />
        <Legend
          wrapperStyle={{ fontSize: 11, color: theme.text }}
          iconType="circle"
          iconSize={8}
        />

        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          // Donut rather than pie: the hole gives the legend room and makes small
          // slices easier to compare by arc length.
          innerRadius="52%"
          outerRadius="78%"
          paddingAngle={2}
          strokeWidth={0}
          animationDuration={ANIMATION_MS}
        >
          {data.map((entry) => (
            <Cell key={entry.id} fill={theme.columns[entry.id as ColumnId]} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
});

export const PriorityChart = memo(function PriorityChart({
  data,
}: {
  data: PriorityBreakdownDatum[];
}) {
  const { theme, axis } = useAxisProps();

  return (
    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid stroke={theme.grid} vertical={false} />
        <XAxis dataKey="column" {...axis} interval={0} />
        <YAxis {...axis} width={44} allowDecimals={false} />

        <Tooltip
          cursor={{ fill: theme.grid, fillOpacity: 0.4 }}
          content={
            <ChartTooltip
              formatter={(value) => `${value} task${value === 1 ? '' : 's'}`}
              footer={(payload) => {
                const total = payload.reduce((sum, entry) => sum + Number(entry.value ?? 0), 0);
                return total > 0 ? `Total: ${total}` : null;
              }}
            />
          }
        />
        <Legend
          wrapperStyle={{ fontSize: 11, color: theme.text, paddingTop: 8 }}
          iconType="circle"
          iconSize={8}
        />

        {/* Stacked so each bar reads as "how much of this column is urgent". */}
        {PRIORITIES.map((priority, index) => (
          <Bar
            key={priority}
            dataKey={priority}
            name={PRIORITY_META[priority].label}
            stackId="priority"
            fill={theme.priorities[priority]}
            maxBarSize={40}
            radius={index === PRIORITIES.length - 1 ? [4, 4, 0, 0] : undefined}
            animationDuration={ANIMATION_MS}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
});

export const CompletionTrendChart = memo(function CompletionTrendChart({
  data,
}: {
  data: TrendDatum[];
}) {
  const { theme, axis } = useAxisProps();

  return (
    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="completion-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme.series.trendFill} stopOpacity={0.35} />
            <stop offset="100%" stopColor={theme.series.trendFill} stopOpacity={0.02} />
          </linearGradient>
        </defs>

        <CartesianGrid stroke={theme.grid} vertical={false} />
        <XAxis
          dataKey="label"
          {...axis}
          // Thin the labels so a 60-day window stays legible at 375px.
          interval={Math.max(0, Math.floor(data.length / 6) - 1)}
          minTickGap={12}
        />
        <YAxis {...axis} width={44} allowDecimals={false} />

        <Tooltip
          content={
            <ChartTooltip formatter={(value, name) => `${value} ${name === 'Completed' ? 'today' : 'total'}`} />
          }
        />

        <Area
          type="monotone"
          dataKey="cumulative"
          name="Cumulative"
          stroke={theme.series.trend}
          strokeWidth={2}
          fill="url(#completion-fill)"
          animationDuration={ANIMATION_MS}
        />
        <Area
          type="monotone"
          dataKey="completed"
          name="Completed"
          stroke={theme.columns.done}
          strokeWidth={1.5}
          fill="transparent"
          animationDuration={ANIMATION_MS}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
});
