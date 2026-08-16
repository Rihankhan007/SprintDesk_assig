export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiError extends Error {
  readonly status: number;
  readonly url: string;
  readonly body: unknown;

  constructor(message: string, options: { status: number; url: string; body?: unknown }) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.url = options.url;
    this.body = options.body ?? null;
  }

  /** Network failure / abort — no HTTP response was received. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }
}

export interface RequestOptions {
  method?: HttpMethod;
  /** Serialised as JSON unless it is already a string or FormData. */
  body?: unknown;
  headers?: Record<string, string>;
  searchParams?: Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
  /**
   * Set to `false` for endpoints that must not carry (or refresh) credentials,
   * e.g. the login and refresh calls themselves.
   */
  auth?: boolean;
}

export interface AuthHooks {
  /** Current in-memory access token, or `null` when unauthenticated. */
  getAccessToken: () => string | null;
  /**
   * Performs a silent refresh and resolves with the new access token, or
   * `null` if the session cannot be recovered. Implementations are expected to
   * de-duplicate concurrent calls.
   */
  refreshAccessToken: () => Promise<string | null>;
  /** Invoked once when a request cannot be recovered by refreshing. */
  onAuthFailure: () => void;
}

export interface HttpClientConfig {
  baseUrl: string;
  auth?: AuthHooks;
  /** Injectable for tests; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

export interface HttpClient {
  request: <T>(path: string, options?: RequestOptions) => Promise<T>;
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) => Promise<T>;
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method'>) => Promise<T>;
  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method'>) => Promise<T>;
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method'>) => Promise<T>;
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method'>) => Promise<T>;
}

function buildUrl(
  baseUrl: string,
  path: string,
  searchParams: RequestOptions['searchParams'],
): string {
  const url = new URL(
    path.replace(/^\//, ''),
    baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`,
  );

  for (const [key, value] of Object.entries(searchParams ?? {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  return url.toString();
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;

  const contentType = response.headers.get('content-type') ?? '';
  try {
    return contentType.includes('application/json')
      ? await response.json()
      : await response.text();
  } catch {
    return null;
  }
}

function errorMessage(status: number, body: unknown): string {
  if (body && typeof body === 'object' && 'message' in body) {
    const message = (body as { message?: unknown }).message;
    if (typeof message === 'string' && message.length > 0) return message;
  }
  if (typeof body === 'string' && body.length > 0 && body.length < 200) return body;
  return `Request failed with status ${status}`;
}

/**
 * A small fetch wrapper that plays the role of an axios-style interceptor
 * chain:
 *
 *   request  → attach `Authorization: Bearer <accessToken>`
 *   response → on 401, silently refresh once and replay the original request
 *
 * The replay is attempted at most once per call so an endpoint that keeps
 * returning 401 with a valid token cannot cause an infinite refresh loop.
 */
export function createHttpClient(config: HttpClientConfig): HttpClient {
  const { baseUrl, auth } = config;

  const request = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
    const { method = 'GET', body, headers = {}, searchParams, signal, auth: useAuth = true } =
      options;

    const url = buildUrl(baseUrl, path, searchParams);
    const withCredentials = useAuth && auth !== undefined;

    const send = async (token: string | null): Promise<Response> => {
      const finalHeaders: Record<string, string> = { Accept: 'application/json', ...headers };
      const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

      if (body !== undefined && !isFormData && !finalHeaders['Content-Type']) {
        finalHeaders['Content-Type'] = 'application/json';
      }
      if (token) {
        finalHeaders.Authorization = `Bearer ${token}`;
      }

      const fetchImpl = config.fetchImpl ?? globalThis.fetch;

      return fetchImpl(url, {
        method,
        headers: finalHeaders,
        body:
          body === undefined
            ? undefined
            : isFormData || typeof body === 'string'
              ? (body as BodyInit)
              : JSON.stringify(body),
        signal,
      });
    };

    let response: Response;
    try {
      response = await send(withCredentials ? auth.getAccessToken() : null);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      throw new ApiError(
        error instanceof Error ? error.message : 'Network request failed',
        { status: 0, url },
      );
    }

    // Response interceptor: recover a single expired access token transparently.
    if (response.status === 401 && withCredentials) {
      const refreshedToken = await auth.refreshAccessToken();

      if (!refreshedToken) {
        auth.onAuthFailure();
        throw new ApiError('Session expired. Please sign in again.', { status: 401, url });
      }

      try {
        response = await send(refreshedToken);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') throw error;
        throw new ApiError(
          error instanceof Error ? error.message : 'Network request failed',
          { status: 0, url },
        );
      }

      if (response.status === 401) {
        auth.onAuthFailure();
        throw new ApiError('Session expired. Please sign in again.', { status: 401, url });
      }
    }

    const payload = await parseBody(response);

    if (!response.ok) {
      throw new ApiError(errorMessage(response.status, payload), {
        status: response.status,
        url,
        body: payload,
      });
    }

    return payload as T;
  };

  return {
    request,
    get: (path, options) => request(path, { ...options, method: 'GET' }),
    post: (path, body, options) => request(path, { ...options, method: 'POST', body }),
    put: (path, body, options) => request(path, { ...options, method: 'PUT', body }),
    patch: (path, body, options) => request(path, { ...options, method: 'PATCH', body }),
    delete: (path, options) => request(path, { ...options, method: 'DELETE' }),
  };
}
