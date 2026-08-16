import { memo } from 'react';
import { cn } from '@/lib/cn';
import { Icon, type IconName } from './Icon';

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps {
  tone?: BadgeTone;
  icon?: IconName;
  className?: string;
  children: React.ReactNode;
}

const tones: Record<BadgeTone, string> = {
  neutral: 'bg-canvas text-fg-muted ring-border-strong',
  brand: 'bg-brand-50 text-brand-700 ring-brand-100',
  success: 'bg-success/10 text-success ring-success/20',
  warning: 'bg-warning/10 text-warning ring-warning/20',
  danger: 'bg-danger/10 text-danger ring-danger/20',
  info: 'bg-info/10 text-info ring-info/20',
};

export const Badge = memo(function Badge({
  tone = 'neutral',
  icon,
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {icon ? <Icon name={icon} className="text-[13px]" /> : null}
      {children}
    </span>
  );
});
