# API reference

SprintDesk has no backend of its own. It composes two public APIs, and this
document records every call it makes, with real request/response shapes and the
client behaviour attached to each. The machine-readable version lives in
[`openapi.yaml`](./openapi.yaml) (OpenAPI 3.1) — paste it into
[editor.swagger.io](https://editor.swagger.io) to browse it.

| Concern         | Provider         | Base URL                              |
| --------------- | ---------------- | ------------------------------------- |
| Authentication  | DummyJSON        | `https://dummyjson.com`               |
| Sprint data     | JSONPlaceholder  | `https://jsonplaceholder.typicode.com`|

Both are public and unkeyed, so there are no secrets to configure. Base URLs are
overridable via `VITE_DUMMYJSON_URL` / `VITE_JSONPLACEHOLDER_URL`.

---

## Authentication

### `POST /auth/login`

Sent with `auth: false`, meaning the client attaches no bearer token and will not
attempt a refresh if it fails — a failure here is a credentials problem, not an
expired session.

```http
POST https://dummyjson.com/auth/login
Content-Type: application/json

{ "username": "emilys", "password": "emilyspass", "expiresInMins": 1 }
```

```json
{
  "id": 1,
  "username": "emilys",
  "email": "emily.johnson@x.dummyjson.com",
  "firstName": "Emily",
  "lastName": "Johnson",
  "gender": "female",
  "image": "https://dummyjson.com/icon/emilys/128",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…",
  "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…"
}
```

On success the client splits the payload: tokens go to the token service
(`accessToken` in memory, `refreshToken` into expiring storage), and the
remaining fields become the `user` in the auth store.

`expiresInMins: 1` is deliberate. A one-minute access token means the
silent-refresh path executes during ordinary use rather than only under test.

**Errors** — `400` with `{ "message": "Invalid credentials" }` is rendered on the
form as *"Invalid credentials. Please check your email and password."* A network
failure becomes *"Unable to reach the server."*

### `POST /auth/refresh`

```http
POST https://dummyjson.com/auth/refresh
Content-Type: application/json

{ "refreshToken": "eyJhbGciOi…", "expiresInMins": 1 }
```

```json
{ "accessToken": "eyJhbGciOi…", "refreshToken": "eyJhbGciOi…" }
```

Called on boot (to rebuild a session) and by the response interceptor on a `401`.
Three behaviours are worth calling out:

- **Single-flight.** Concurrent callers share one in-flight promise, so a burst
  of parallel `401`s produces exactly one refresh request.
- **Rotation.** The returned refresh token replaces the stored one, keeping the
  lifetime implied by the original "Remember me" choice.
- **Failure handling.** `401`/`403` clears all credentials and ends the session;
  a *network* error resolves to `null` without clearing anything, so a dropped
  connection does not sign the user out.

### `GET /auth/me`

```http
GET https://dummyjson.com/auth/me
Authorization: Bearer <accessToken>
```

Validates a restored session and populates the account menu. Because it runs
immediately after a reload, this is usually the request that exercises the
refresh-and-replay path.

---

## Board data

### `GET /todos?_limit=30`

```json
[{ "userId": 1, "id": 1, "title": "delectus aut autem", "completed": false }]
```

Fetched once per session, in parallel with `/users`, then mapped into the board's
task model. The upstream record has no priority, estimate, assignee role, due
date or sprint, so those are derived from the todo id with a deterministic hash:

| Task field    | Derived from                                                        |
| ------------- | ------------------------------------------------------------------- |
| `columnId`    | `completed → Done`; otherwise spread over Backlog / In Progress / Review |
| `priority`    | Hashed from id, weighted towards medium/high                         |
| `storyPoints` | Hashed from id onto the 1/2/3/5/8 scale                              |
| `sprintId`    | Lower ids land in earlier sprints, so velocity has a shape           |
| `dueDate`     | Offset within the sprint window                                      |
| `completedAt` | Set for Done tasks, within their sprint window                       |
| `assigneeId`  | `userId` mapped onto the `/users` list                               |

Determinism is the point: the same id always produces the same card, so a reload
does not reshuffle the board and the analytics are reproducible.

**After the first fetch this endpoint is not called again.** The Zustand store
becomes authoritative, because JSONPlaceholder cannot persist edits and a
refetch would silently discard the user's work.

### `GET /users`

```json
[{ "id": 1, "name": "Leanne Graham", "email": "Sincere@april.biz", "company": { "bs": "harness real-time e-markets" } }]
```

Becomes the assignee list. `company.bs` is reused as a display role; avatars come
from a deterministic DiceBear URL keyed on the name, since JSONPlaceholder has no
image field.

---

## Notifications

### `GET /posts?_limit=5&_start=<offset>`

```json
[{ "userId": 1, "id": 1, "title": "sunt aut facere repellat…", "body": "quia et suscipit…" }]
```

Polled every 15 seconds (`VITE_NOTIFICATION_POLL_MS`) while the tab is visible.
Any post id not previously seen becomes an unread notification; the newest 20 are
kept in persisted state.

Two implementation notes:

- **Why `_start` rotates.** `?_limit=5` alone returns the same five ids forever,
  so after the first poll nothing could ever be new. Advancing the offset by one
  page per poll yields a realistic stream of arrivals from the real endpoint. The
  window wraps at 100, the size of the corpus.
- **Why the query key is static.** The offset lives in a ref rather than the
  TanStack Query key. Were it part of the key, advancing it would trigger an
  immediate refetch and the "poll" would run as fast as the network allows
  instead of once per interval.

Polling stops completely on a hidden tab (`refetchInterval: false` via the
visibility hook) and resumes when the tab is shown again. When new notifications
arrive while the panel is closed, a single deduplicated toast is raised rather
than one per item.

---

## Client-side error contract

Every failure is normalised to an `ApiError` before it reaches feature code:

| Situation                  | `status` | Client behaviour                                     |
| -------------------------- | -------- | ---------------------------------------------------- |
| Network failure / DNS      | `0`      | `isNetworkError`; retried once by TanStack Query      |
| `401` on an authed request | `401`    | Silent refresh, then one replay of the original call  |
| `401` after the replay     | `401`    | Session cleared, redirect to `/login`                 |
| Other `4xx`               | as sent  | Surfaced with the API's `message`; not retried        |
| `5xx`                     | as sent  | Retried once, then surfaced                           |
