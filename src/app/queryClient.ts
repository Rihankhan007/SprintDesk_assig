import { QueryClient } from '@tanstack/react-query';
import { ApiError } from '@/lib/http';

/**
 * A 4xx means the request itself was wrong — retrying it just delays the error.
 * Network failures and 5xx are worth one retry.
 */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false;
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return true;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: shouldRetry,
      // Board and analytics read from the Zustand store, so aggressive
      // background refetching would cost requests without changing the UI.
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});
