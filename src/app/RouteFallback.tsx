import { Skeleton } from '@/components/ui';

/**
 * Suspense fallback for lazily loaded routes. It mirrors the eventual page
 * layout (header, stat row, content block) so the transition does not shift
 * content around once the chunk arrives.
 */
export function RouteFallback({ label }: { label: string }) {
  return (
    <div className="flex flex-1 flex-col gap-4" role="status" aria-busy="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-3 w-72" />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full" />
        ))}
      </div>

      <Skeleton className="h-64 w-full" />
      <span className="sr-only">{label}</span>
    </div>
  );
}
