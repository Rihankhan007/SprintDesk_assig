import { memo } from 'react';
import { Card, Icon, type IconName } from '@/components/ui';
import { cn } from '@/lib/cn';

export interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  icon: IconName;
  tone?: 'brand' | 'success' | 'warning' | 'danger' | 'info';
  /** Optional progress bar, 0–100. */
  progress?: number;
}

const tones = {
  brand: 'bg-brand-50 text-brand-600',
  success: 'bg-success/10 text-success',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-danger/10 text-danger',
  info: 'bg-info/10 text-info',
} as const;

export const StatCard = memo(function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'brand',
  progress,
}: StatCardProps) {
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <span
          className={cn('flex h-9 w-9 items-center justify-center rounded-lg', tones[tone])}
          aria-hidden="true"
        >
          <Icon name={icon} className="text-lg" />
        </span>

        <div className="min-w-0">
          <p className="text-xs font-medium text-fg-subtle">{label}</p>
          <p className="mt-0.5 text-xl font-semibold tracking-tight text-fg">{value}</p>
          {hint ? <p className="mt-0.5 text-[11px] text-fg-subtle">{hint}</p> : null}
        </div>
      </div>

      {progress !== undefined ? (
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-canvas"
          role="progressbar"
          aria-valuenow={Math.round(progress)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${label} progress`}
        >
          <div
            className="h-full rounded-full bg-brand-600 transition-[width] duration-500"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      ) : null}
    </Card>
  );
});
