import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { usePageVisibility } from '@/hooks/usePageVisibility';
import { useToast } from '@/hooks/useToast';
import { env } from '@/lib/env';
import { fetchNotificationPosts, NOTIFICATION_PAGE_SIZE } from './api';
import { useNotificationStore } from './store';

export interface UseNotificationPollingOptions {
  enabled: boolean;
  /** Suppresses toasts while the panel is open — the user can already see them. */
  isPanelOpen: boolean;
}

/**
 * Simulated real-time feed.
 *
 * The query key is intentionally static while the `_start` offset lives in a
 * ref: if the cursor were part of the key, advancing it would trigger an
 * immediate refetch and the poll would run as fast as the network allows
 * instead of once per interval.
 */
export function useNotificationPolling({ enabled, isPanelOpen }: UseNotificationPollingOptions) {
  const isVisible = usePageVisibility();
  const ingest = useNotificationStore((state) => state.ingest);
  const advanceCursor = useNotificationStore((state) => state.advanceCursor);
  const cursor = useNotificationStore((state) => state.pollCursor);
  const { toast } = useToast();

  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;

  const isPanelOpenRef = useRef(isPanelOpen);
  isPanelOpenRef.current = isPanelOpen;

  const query = useQuery({
    queryKey: ['notifications', 'poll'],
    queryFn: ({ signal }) => fetchNotificationPosts(cursorRef.current, signal),
    enabled: enabled && isVisible,
    // `false` stops the timer entirely while the tab is hidden; it resumes on
    // the next visibility change because the flag flips this component's props.
    refetchInterval: isVisible ? env.notificationPollMs : false,
    refetchIntervalInBackground: false,
    staleTime: 0,
    gcTime: 60_000,
    retry: 1,
  });

  const lastHandledRef = useRef<PostBatchKey | null>(null);

  useEffect(() => {
    if (!query.data) return;

    // `data` keeps its identity between renders, so guard against re-ingesting
    // the same batch when an unrelated state change re-runs this effect.
    const batchKey = query.data.map((post) => post.id).join(',');
    if (lastHandledRef.current === batchKey) return;
    lastHandledRef.current = batchKey;

    const fresh = ingest(query.data);
    advanceCursor(NOTIFICATION_PAGE_SIZE);

    if (fresh.length === 0 || isPanelOpenRef.current) return;

    toast({
      title: fresh.length === 1 ? 'New notification' : `${fresh.length} new notifications`,
      description: fresh[0]?.body,
      variant: 'info',
      // Collapses bursts into a single toast instead of stacking them.
      dedupeKey: 'notifications-arrived',
    });
  }, [advanceCursor, ingest, query.data, toast]);

  return {
    isPolling: enabled && isVisible,
    isFetching: query.isFetching,
    error: query.error,
  };
}

type PostBatchKey = string;
