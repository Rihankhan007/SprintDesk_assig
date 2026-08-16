import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createHttpClient, type AuthHooks } from './http';

const BASE_URL = 'https://api.test';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function authHeaderOf(call: unknown[]): string | undefined {
  const init = call[1] as RequestInit | undefined;
  return (init?.headers as Record<string, string> | undefined)?.Authorization;
}

interface Harness {
  fetchImpl: ReturnType<typeof vi.fn>;
  auth: AuthHooks;
  refreshAccessToken: ReturnType<typeof vi.fn>;
  onAuthFailure: ReturnType<typeof vi.fn>;
  setAccessToken: (token: string | null) => void;
}

/**
 * Builds a client with an injected fetch and a token store that behaves like the
 * real one: `refreshAccessToken` swaps the in-memory token that subsequent
 * requests will pick up.
 */
function createHarness(options: { refreshTo?: string | null } = {}): Harness {
  let accessToken: string | null = 'expired-token';

  const refreshAccessToken = vi.fn(async () => {
    const next = options.refreshTo === undefined ? 'fresh-token' : options.refreshTo;
    accessToken = next;
    return next;
  });

  const onAuthFailure = vi.fn();
  const fetchImpl = vi.fn();

  return {
    fetchImpl,
    refreshAccessToken,
    onAuthFailure,
    setAccessToken: (token) => {
      accessToken = token;
    },
    auth: {
      getAccessToken: () => accessToken,
      refreshAccessToken,
      onAuthFailure,
    },
  };
}

describe('createHttpClient — request interceptor', () => {
  it('attaches the bearer token to authenticated requests', async () => {
    const harness = createHarness();
    harness.setAccessToken('valid-token');
    harness.fetchImpl.mockResolvedValue(jsonResponse({ id: 1 }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await client.get('/auth/me');

    expect(authHeaderOf(harness.fetchImpl.mock.calls[0]!)).toBe('Bearer valid-token');
  });

  it('omits the Authorization header when auth is disabled for the call', async () => {
    const harness = createHarness();
    harness.fetchImpl.mockResolvedValue(jsonResponse({ accessToken: 'x' }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await client.post('/auth/login', { username: 'emilys' }, { auth: false });

    expect(authHeaderOf(harness.fetchImpl.mock.calls[0]!)).toBeUndefined();
    expect(harness.refreshAccessToken).not.toHaveBeenCalled();
  });

  it('serialises the body as JSON and appends search params', async () => {
    const harness = createHarness();
    harness.fetchImpl.mockResolvedValue(jsonResponse({ ok: true }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await client.post('/todos', { title: 'Ship it' }, { searchParams: { _limit: 30 } });

    const [url, init] = harness.fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/todos?_limit=30');
    expect(init.body).toBe(JSON.stringify({ title: 'Ship it' }));
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });
});

describe('createHttpClient — silent refresh and retry', () => {
  let harness: Harness;

  beforeEach(() => {
    harness = createHarness();
  });

  it('refreshes once on 401 and replays the original request with the new token', async () => {
    harness.fetchImpl
      .mockResolvedValueOnce(jsonResponse({ message: 'Token expired' }, 401))
      .mockResolvedValueOnce(jsonResponse({ id: 1, username: 'emilys' }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    const result = await client.get<{ username: string }>('/auth/me');

    expect(result.username).toBe('emilys');
    expect(harness.refreshAccessToken).toHaveBeenCalledOnce();
    expect(harness.fetchImpl).toHaveBeenCalledTimes(2);
    expect(authHeaderOf(harness.fetchImpl.mock.calls[0]!)).toBe('Bearer expired-token');
    expect(authHeaderOf(harness.fetchImpl.mock.calls[1]!)).toBe('Bearer fresh-token');
    expect(harness.onAuthFailure).not.toHaveBeenCalled();
  });

  it('replays the request with its original method, body and query', async () => {
    harness.fetchImpl
      .mockResolvedValueOnce(jsonResponse({ message: 'Token expired' }, 401))
      .mockResolvedValueOnce(jsonResponse({ id: 7 }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await client.patch('/todos/7', { completed: true }, { searchParams: { verbose: true } });

    const [firstUrl, firstInit] = harness.fetchImpl.mock.calls[0] as [string, RequestInit];
    const [retryUrl, retryInit] = harness.fetchImpl.mock.calls[1] as [string, RequestInit];

    expect(retryUrl).toBe(firstUrl);
    expect(retryInit.method).toBe('PATCH');
    expect(retryInit.body).toBe(firstInit.body);
  });

  it('signals auth failure and throws when the refresh token is rejected', async () => {
    harness = createHarness({ refreshTo: null });
    harness.fetchImpl.mockResolvedValue(jsonResponse({ message: 'Token expired' }, 401));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await expect(client.get('/auth/me')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
    });

    expect(harness.refreshAccessToken).toHaveBeenCalledOnce();
    // The request is not replayed when there is no new token.
    expect(harness.fetchImpl).toHaveBeenCalledTimes(1);
    expect(harness.onAuthFailure).toHaveBeenCalledOnce();
  });

  it('gives up after a single retry when the replay also returns 401', async () => {
    harness.fetchImpl.mockResolvedValue(jsonResponse({ message: 'Token expired' }, 401));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await expect(client.get('/auth/me')).rejects.toBeInstanceOf(ApiError);

    // Two attempts, one refresh — no infinite refresh loop.
    expect(harness.fetchImpl).toHaveBeenCalledTimes(2);
    expect(harness.refreshAccessToken).toHaveBeenCalledOnce();
    expect(harness.onAuthFailure).toHaveBeenCalledOnce();
  });

  it('does not refresh for a 401 on an unauthenticated call', async () => {
    harness.fetchImpl.mockResolvedValue(jsonResponse({ message: 'Invalid credentials' }, 401));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await expect(
      client.post('/auth/login', { username: 'nobody' }, { auth: false }),
    ).rejects.toMatchObject({ status: 401, message: 'Invalid credentials' });

    expect(harness.refreshAccessToken).not.toHaveBeenCalled();
    expect(harness.onAuthFailure).not.toHaveBeenCalled();
  });

  it('lets each concurrent 401 delegate to the token service, which de-duplicates', async () => {
    harness.fetchImpl
      .mockResolvedValueOnce(jsonResponse({ message: 'Token expired' }, 401))
      .mockResolvedValueOnce(jsonResponse({ message: 'Token expired' }, 401))
      .mockResolvedValue(jsonResponse({ ok: true }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      auth: harness.auth,
      fetchImpl: harness.fetchImpl as unknown as typeof fetch,
    });

    await Promise.all([client.get('/todos'), client.get('/users')]);

    expect(harness.refreshAccessToken).toHaveBeenCalledTimes(2);
    expect(harness.fetchImpl).toHaveBeenCalledTimes(4);
  });
});

describe('createHttpClient — error handling', () => {
  it('wraps a network failure as a status-0 ApiError', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const error = await client.get('/todos').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).isNetworkError).toBe(true);
  });

  it('surfaces the API-provided message for a failed response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ message: 'Task not found' }, 404));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.get('/todos/999')).rejects.toMatchObject({
      status: 404,
      message: 'Task not found',
    });
  });

  it('resolves with null for a 204 response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const client = createHttpClient({
      baseUrl: BASE_URL,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.delete('/todos/1')).resolves.toBeNull();
  });
});
