import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions, type RenderResult } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { ToastViewport } from '@/components/ui';

export interface RenderWithProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  route?: string;
  /** Mount the toast viewport for tests that assert on toast output. */
  withToasts?: boolean;
}

/**
 * Renders a feature in isolation with the providers it expects. Each call gets a
 * fresh QueryClient with retries disabled, so a deliberately failing request
 * fails immediately instead of after a backoff.
 */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', withToasts = false, ...options }: RenderWithProvidersOptions = {},
): RenderResult & { queryClient: QueryClient } {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        {ui}
        {withToasts ? <ToastViewport /> : null}
      </MemoryRouter>
    </QueryClientProvider>,
    options,
  );

  return { ...result, queryClient };
}
