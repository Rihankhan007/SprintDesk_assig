import { vi } from 'vitest';

export const DEMO_USER = {
  id: 1,
  username: 'emilys',
  email: 'emily.johnson@x.dummyjson.com',
  firstName: 'Emily',
  lastName: 'Johnson',
  gender: 'female',
  image: 'https://dummyjson.com/icon/emilys/128',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export interface MockApiOptions {
  /** Fails the login request, for the invalid-credentials path. */
  loginStatus?: number;
  todos?: { id: number; userId: number; title: string; completed: boolean }[];
  /** Pre-seed a valid session by answering the boot-time refresh call. */
  refreshSucceeds?: boolean;
}

/**
 * Routes the whole app's network surface (DummyJSON auth + JSONPlaceholder data)
 * through a single fetch stub. Integration tests can then exercise real routing,
 * guards and stores without a server.
 */
export function mockApi(options: MockApiOptions = {}) {
  const {
    loginStatus = 200,
    refreshSucceeds = false,
    todos = [
      { id: 1, userId: 1, title: 'delectus aut autem', completed: false },
      { id: 2, userId: 1, title: 'quis ut nam facilis', completed: true },
      { id: 3, userId: 2, title: 'fugiat veniam minus', completed: false },
    ],
  } = options;

  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();

    if (url.includes('/auth/login')) {
      return loginStatus === 200
        ? json({ ...DEMO_USER, accessToken: 'access-token', refreshToken: 'refresh-token' })
        : json({ message: 'Invalid credentials' }, loginStatus);
    }

    if (url.includes('/auth/refresh')) {
      return refreshSucceeds
        ? json({ accessToken: 'access-token', refreshToken: 'refresh-token' })
        : json({ message: 'Invalid refresh token' }, 401);
    }

    if (url.includes('/auth/me')) return json(DEMO_USER);

    if (url.includes('/todos')) return json(todos);

    if (url.includes('/users')) {
      return json([
        { id: 1, name: 'Leanne Graham', email: 'leanne@example.com', company: { bs: 'ship value' } },
        { id: 2, name: 'Ervin Howell', email: 'ervin@example.com', company: { bs: 'scale teams' } },
      ]);
    }

    if (url.includes('/posts')) {
      return json([{ id: 1, userId: 1, title: 'Sprint retro moved to Friday', body: 'See calendar.' }]);
    }

    return json({ message: `Unhandled request: ${url}` }, 404);
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
