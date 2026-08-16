import { useCallback, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { EmptyState, type EmptyStateProps } from './Card';
import { Icon } from './Icon';
import { SkeletonRows } from './Skeleton';

export interface DataTableColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Providing this makes the column sortable. */
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'center' | 'right';
  className?: string;
  /** Collapse the column below a breakpoint instead of squeezing the table. */
  hideBelow?: 'sm' | 'md' | 'lg';
}

export interface DataTableProps<T> {
  /** Describes the table for screen readers; visually hidden by default. */
  caption: string;
  columns: ReadonlyArray<DataTableColumn<T>>;
  data: readonly T[];
  getRowId: (row: T) => string;
  isLoading?: boolean;
  emptyState?: EmptyStateProps;
  onRowClick?: (row: T) => void;
  getRowLabel?: (row: T) => string;
  initialSort?: { columnId: string; direction: SortDirection };
  /** Omit to render every row without pagination. */
  pageSize?: number;
  className?: string;
}

export type SortDirection = 'asc' | 'desc';

const hideBelowClasses = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
} as const;

const alignClasses = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
} as const;

/**
 * Generic table with client-side sorting and pagination.
 *
 * Kept deliberately headless-ish: callers supply `cell` renderers so the table
 * never needs to know about domain types, and sorting is opt-in per column via
 * `sortValue`. Sort state is exposed to assistive tech through `aria-sort` on
 * the header cells.
 */
export function DataTable<T>({
  caption,
  columns,
  data,
  getRowId,
  isLoading = false,
  emptyState,
  onRowClick,
  getRowLabel,
  initialSort,
  pageSize,
  className,
}: DataTableProps<T>) {
  const [sort, setSort] = useState<{ columnId: string; direction: SortDirection } | null>(
    initialSort ?? null,
  );
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    if (!sort) return data;

    const column = columns.find((candidate) => candidate.id === sort.columnId);
    if (!column?.sortValue) return data;

    const { sortValue } = column;
    const factor = sort.direction === 'asc' ? 1 : -1;

    return [...data].sort((left, right) => {
      const a = sortValue(left);
      const b = sortValue(right);

      if (typeof a === 'number' && typeof b === 'number') return (a - b) * factor;
      return String(a).localeCompare(String(b), undefined, { numeric: true }) * factor;
    });
  }, [columns, data, sort]);

  const pageCount = pageSize ? Math.max(1, Math.ceil(sorted.length / pageSize)) : 1;
  const safePage = Math.min(page, pageCount - 1);
  const rows = useMemo(
    () => (pageSize ? sorted.slice(safePage * pageSize, safePage * pageSize + pageSize) : sorted),
    [pageSize, safePage, sorted],
  );

  const toggleSort = useCallback((columnId: string) => {
    setSort((current) => {
      if (current?.columnId !== columnId) return { columnId, direction: 'asc' };
      if (current.direction === 'asc') return { columnId, direction: 'desc' };
      return null;
    });
    setPage(0);
  }, []);

  const handleRowKeyDown = (event: React.KeyboardEvent, row: T) => {
    if (!onRowClick) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onRowClick(row);
    }
  };

  const showEmpty = !isLoading && rows.length === 0;

  return (
    <div className={cn('flex flex-col', className)}>
      <div className="scroll-thin overflow-x-auto" aria-busy={isLoading}>
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>

          <thead>
            <tr className="border-b border-border">
              {columns.map((column) => {
                const isSorted = sort?.columnId === column.id;
                const sortable = Boolean(column.sortValue);

                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={
                      sortable
                        ? isSorted
                          ? sort.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none'
                        : undefined
                    }
                    className={cn(
                      'whitespace-nowrap px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle',
                      alignClasses[column.align ?? 'left'],
                      column.hideBelow && hideBelowClasses[column.hideBelow],
                    )}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.id)}
                        className="inline-flex items-center gap-1 rounded transition-colors hover:text-fg"
                      >
                        {column.header}
                        <Icon
                          name={isSorted && sort.direction === 'desc' ? 'chevronDown' : 'chevronUp'}
                          className={cn('text-sm', !isSorted && 'opacity-30')}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              <SkeletonRows columns={columns.length} />
            ) : (
              rows.map((row) => (
                <tr
                  key={getRowId(row)}
                  tabIndex={onRowClick ? 0 : undefined}
                  role={onRowClick ? 'button' : undefined}
                  aria-label={onRowClick ? getRowLabel?.(row) : undefined}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={(event) => handleRowKeyDown(event, row)}
                  className={cn(
                    'border-b border-border last:border-0',
                    onRowClick && 'cursor-pointer transition-colors hover:bg-canvas',
                  )}
                >
                  {columns.map((column) => (
                    <td
                      key={column.id}
                      className={cn(
                        'px-4 py-3 align-middle text-fg',
                        alignClasses[column.align ?? 'left'],
                        column.hideBelow && hideBelowClasses[column.hideBelow],
                        column.className,
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showEmpty ? (
        <EmptyState
          title={emptyState?.title ?? 'Nothing to show'}
          description={emptyState?.description}
          icon={emptyState?.icon}
          action={emptyState?.action}
        />
      ) : null}

      {pageSize && pageCount > 1 ? (
        <nav
          aria-label="Table pagination"
          className="flex items-center justify-between gap-3 border-t border-border px-4 py-3"
        >
          <p className="text-xs text-fg-subtle" aria-live="polite">
            Page {safePage + 1} of {pageCount} · {sorted.length} rows
          </p>

          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon="chevronLeft"
              disabled={safePage === 0}
              onClick={() => setPage((current) => Math.max(0, current - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              rightIcon="chevronRight"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
            >
              Next
            </Button>
          </div>
        </nav>
      ) : null}
    </div>
  );
}
