import { memo, useMemo } from 'react';
import { Button, Input, Select, type SelectOption } from '@/components/ui';
import { useBoardStore } from '../store';
import { PRIORITIES, PRIORITY_META, type Priority } from '../types';

export interface BoardToolbarProps {
  canUndo: boolean;
  onUndo: () => void;
  onCreateTask: () => void;
  visibleCount: number;
  totalCount: number;
}

const PRIORITY_FILTER_OPTIONS: SelectOption<string>[] = [
  { value: 'all', label: 'All priorities' },
  ...PRIORITIES.map((priority) => ({
    value: priority,
    label: PRIORITY_META[priority].label,
    swatchClassName: PRIORITY_META[priority].swatch,
  })),
];

export const BoardToolbar = memo(function BoardToolbar({
  canUndo,
  onUndo,
  onCreateTask,
  visibleCount,
  totalCount,
}: BoardToolbarProps) {
  const filters = useBoardStore((state) => state.filters);
  const setFilters = useBoardStore((state) => state.setFilters);
  const resetFilters = useBoardStore((state) => state.resetFilters);
  const assignees = useBoardStore((state) => state.assignees);

  const assigneeOptions = useMemo<SelectOption<string>[]>(
    () => [
      { value: 'all', label: 'All assignees' },
      ...assignees.map((assignee) => ({ value: String(assignee.id), label: assignee.name })),
    ],
    [assignees],
  );

  const isFiltered = filters.priority !== 'all' || filters.assigneeId !== 'all' || filters.query !== '';

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-3 lg:flex-row lg:items-end">
      <Input
        label="Search tasks"
        hideLabel
        leadingIcon="search"
        type="search"
        placeholder="Search by title or key…"
        value={filters.query}
        onChange={(event) => setFilters({ query: event.target.value })}
        containerClassName="lg:w-64"
      />

      <div className="grid grid-cols-2 gap-3 lg:flex lg:items-end">
        <Select
          label="Priority"
          hideLabel
          value={filters.priority}
          options={PRIORITY_FILTER_OPTIONS}
          onChange={(value) => setFilters({ priority: value as 'all' | Priority })}
          containerClassName="lg:w-44"
        />

        <Select
          label="Assignee"
          hideLabel
          value={filters.assigneeId === 'all' ? 'all' : String(filters.assigneeId)}
          options={assigneeOptions}
          onChange={(value) => setFilters({ assigneeId: value === 'all' ? 'all' : Number(value) })}
          containerClassName="lg:w-48"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
        {isFiltered ? (
          <>
            <p className="text-xs text-fg-subtle" role="status">
              {visibleCount} of {totalCount} tasks
            </p>
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Clear
            </Button>
          </>
        ) : null}

        <Button
          variant="outline"
          size="md"
          leftIcon="undo"
          onClick={onUndo}
          disabled={!canUndo}
          // Discoverability for the shortcut without a tooltip component.
          title="Undo last move (Ctrl/⌘ + Z)"
        >
          Undo move
        </Button>

        <Button leftIcon="plus" onClick={onCreateTask}>
          New task
        </Button>
      </div>
    </div>
  );
});
