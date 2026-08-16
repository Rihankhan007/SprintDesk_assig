const dayFormatter = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const dayWithYearFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});
const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

/** Whole days from today to `isoDate`; negative when in the past. */
export function daysUntil(isoDate: string): number {
  const target = startOfDay(new Date(isoDate));
  const today = startOfDay(new Date());
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

export function formatDate(isoDate: string, options?: { withYear?: boolean }): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return options?.withYear ? dayWithYearFormatter.format(date) : dayFormatter.format(date);
}

export function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);
  return Number.isNaN(date.getTime()) ? '—' : dateTimeFormatter.format(date);
}

/**
 * Compact relative time ("in 3d", "2d ago"). Deliberately short: due dates sit
 * on dense cards where a full sentence would wrap.
 */
export function formatDueDate(isoDate: string): { label: string; isOverdue: boolean; isDueSoon: boolean } {
  const days = daysUntil(isoDate);

  if (days === 0) return { label: 'Due today', isOverdue: false, isDueSoon: true };
  if (days === 1) return { label: 'Due tomorrow', isOverdue: false, isDueSoon: true };
  if (days < 0) {
    return {
      label: `${Math.abs(days)}d overdue`,
      isOverdue: true,
      isDueSoon: false,
    };
  }

  return { label: formatDate(isoDate), isOverdue: false, isDueSoon: days <= 3 };
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.round(diffMs / 60_000);

  if (Number.isNaN(minutes)) return '—';
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;

  return formatDate(isoDate);
}

/** `1,234` — used for counters where the raw number can grow. */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value);
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

/** Today's date as `YYYY-MM-DD`, suitable for `<input type="date">`. */
export function todayInputValue(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}
