import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { fetchBoardSnapshot } from './api';
import { useBoardStore } from './store';

export const boardQueryKey = ['board', 'snapshot'] as const;

/**
 * Bridges server state (TanStack Query) and client state (Zustand).
 *
 * The fetch runs only while the board has never been hydrated: once the 30
 * tasks are in the store, that store is authoritative, and refetching would
 * either discard local edits or require conflict resolution against an API that
 * cannot persist them. `Resync` in the UI is the explicit, user-initiated way
 * back to server data.
 */
export function useBoardData() {
  const hydrate = useBoardStore((state) => state.hydrate);
  const hydratedAt = useBoardStore((state) => state.hydratedAt);
  const taskCount = useBoardStore((state) => Object.keys(state.tasks).length);

  const needsHydration = !hydratedAt || taskCount === 0;

  const query = useQuery({
    queryKey: boardQueryKey,
    queryFn: ({ signal }) => fetchBoardSnapshot(signal),
    enabled: needsHydration,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: 1,
  });

  useEffect(() => {
    if (query.data) hydrate(query.data, { force: taskCount === 0 });
  }, [hydrate, query.data, taskCount]);

  return {
    isLoading: needsHydration && query.isPending,
    isError: needsHydration && query.isError,
    error: query.error,
    refetch: query.refetch,
    /** Server data was fetched at least once this session. */
    isFetching: query.isFetching,
  };
}
