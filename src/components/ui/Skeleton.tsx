import { cn } from '@/lib/cn';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Tailwind size classes, e.g. `h-4 w-32`. */
  className?: string;
  circle?: boolean;
}

/**
 * Skeletons are `aria-hidden`: the loading state is announced once by the
 * wrapping region's `aria-busy`, so exposing every placeholder block would just
 * spam a screen reader.
 */
export function Skeleton({ className, circle = false, ...rest }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative overflow-hidden bg-border/70',
        circle ? 'rounded-full' : 'rounded-md',
        // Shimmer instead of pulse: it reads as "in progress" rather than "broken".
        'after:absolute after:inset-0 after:-translate-x-full after:animate-[shimmer_1.6s_infinite]',
        'after:bg-gradient-to-r after:from-transparent after:via-white/25 after:to-transparent',
        className,
      )}
      {...rest}
    />
  );
}

export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={cn('h-3', index === lines - 1 ? 'w-2/3' : 'w-full')}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cn('rounded-card border border-border bg-surface p-4', className)}>
      <div className="flex items-center gap-3">
        <Skeleton circle className="h-8 w-8" />
        <Skeleton className="h-3 w-24" />
      </div>
      <SkeletonText className="mt-4" lines={2} />
    </div>
  );
}

/** Column-count-aware placeholder used by `DataTable` while loading. */
export function SkeletonRows({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <tr key={rowIndex} className="border-b border-border last:border-0">
          {Array.from({ length: columns }, (_, columnIndex) => (
            <td key={columnIndex} className="px-4 py-3">
              <Skeleton className={cn('h-3', columnIndex === 0 ? 'w-40' : 'w-16')} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
