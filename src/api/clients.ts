import { tokenService } from '@/features/auth/token-service';
import { env } from '@/lib/env';
import { createHttpClient } from '@/lib/http';

/**
 * Authenticated client (DummyJSON): attaches the Bearer token, silently
 * refreshes on 401 and replays the original request.
 */
export const dummyJsonClient = createHttpClient({
  baseUrl: env.dummyJsonUrl,
  auth: {
    getAccessToken: () => tokenService.getAccessToken(),
    refreshAccessToken: () => tokenService.refresh(),
    onAuthFailure: () => tokenService.notifySessionEnded(),
  },
});

/**
 * Public client (JSONPlaceholder): the API is unauthenticated, so sending a
 * Bearer token would be meaningless noise.
 */
export const jsonPlaceholderClient = createHttpClient({
  baseUrl: env.jsonPlaceholderUrl,
});
