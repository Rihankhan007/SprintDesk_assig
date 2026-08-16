import type { TooltipProps } from 'recharts';
import { useChartTheme } from '../chartTheme';

type Formatter = (value: number, name: string) => string;

export interface ChartTooltipProps extends TooltipProps<number, string> {
  formatter?: Formatter;
  /** Appended to the tooltip heading, e.g. a total. */
  footer?: (payload: readonly { name?: string; value?: number }[]) => string | null;
}

/**
 * Recharts' default tooltip cannot be themed with CSS custom properties, so the
 * app supplies its own. It is rendered by Recharts on hover/focus.
 */
export function ChartTooltip({ active, payload, label, formatter, footer }: ChartTooltipProps) {
  const theme = useChartTheme();

  if (!active || !payload || payload.length === 0) return null;

  const footerText = footer?.(payload as readonly { name?: string; value?: number }[]) ?? null;

  return (
    <div
      className="rounded-lg border px-3 py-2 text-xs shadow-popover"
      style={{
        backgroundColor: theme.tooltipBackground,
        borderColor: theme.tooltipBorder,
        color: theme.text,
      }}
    >
      {label !== undefined ? (
        <p className="mb-1 font-semibold" style={{ color: theme.text }}>
          {String(label)}
        </p>
      ) : null}

      <ul className="flex flex-col gap-0.5">
        {payload.map((entry) => (
          <li key={`${entry.name}-${entry.value}`} className="flex items-center gap-2">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: entry.color ?? theme.series.completed }}
              aria-hidden="true"
            />
            <span className="capitalize">{entry.name}</span>
            <span className="ml-auto font-semibold">
              {formatter
                ? formatter(Number(entry.value ?? 0), String(entry.name ?? ''))
                : Number(entry.value ?? 0)}
            </span>
          </li>
        ))}
      </ul>

      {footerText ? (
        <p className="mt-1 border-t pt-1" style={{ borderColor: theme.tooltipBorder }}>
          {footerText}
        </p>
      ) : null}
    </div>
  );
}
