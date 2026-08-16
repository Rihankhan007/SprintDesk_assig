import { useMemo } from 'react';
import { useResolvedTheme } from '@/store/theme';
import type { ColumnId, Priority } from '@/features/board/types';

export interface ChartTheme {
  axis: string;
  grid: string;
  tooltipBackground: string;
  tooltipBorder: string;
  text: string;
  series: { committed: string; completed: string; trend: string; trendFill: string };
  columns: Record<ColumnId, string>;
  priorities: Record<Priority, string>;
}

/**
 * SVG cannot resolve the app's CSS custom properties, so chart colours are
 * defined as literals per theme. Hues are shared with the Tailwind tokens and
 * lightened for dark mode to keep contrast against the dark surface.
 */
const light: ChartTheme = {
  axis: '#80889b',
  grid: '#e2e5ee',
  tooltipBackground: '#ffffff',
  tooltipBorder: '#e2e5ee',
  text: '#525a6e',
  series: {
    committed: '#c7d2fe',
    completed: '#4f46e5',
    trend: '#4f46e5',
    trendFill: '#6366f1',
  },
  columns: {
    backlog: '#94a3b8',
    in_progress: '#0284c7',
    review: '#d97706',
    done: '#16a34a',
  },
  priorities: {
    low: '#cbd5e1',
    medium: '#38bdf8',
    high: '#f59e0b',
    urgent: '#dc2626',
  },
};

const dark: ChartTheme = {
  axis: '#767e91',
  grid: '#282d3c',
  tooltipBackground: '#1c202c',
  tooltipBorder: '#394152',
  text: '#9ea6b9',
  series: {
    committed: '#3b3f66',
    completed: '#8184fa',
    trend: '#8184fa',
    trendFill: '#6d6ef5',
  },
  columns: {
    backlog: '#64748b',
    in_progress: '#38bdf8',
    review: '#f59e0b',
    done: '#34c76c',
  },
  priorities: {
    low: '#475569',
    medium: '#38bdf8',
    high: '#f59e0b',
    urgent: '#f87171',
  },
};

export function useChartTheme(): ChartTheme {
  const resolved = useResolvedTheme();
  return useMemo(() => (resolved === 'dark' ? dark : light), [resolved]);
}
