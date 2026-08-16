# SprintDesk

A sprint management dashboard for software teams: a drag-and-drop Kanban board,
sprint analytics derived from live board data, a polled notification feed, and a
hand-built design system — all on React 18, TypeScript (strict) and Vite.

```bash
npm install
npm run dev     # http://localhost:5173  →  sign in with emilys / emilyspass
```

**Documentation:** [architecture and design decisions](./ARCHITECTURE.md) ·
[API reference](./docs/API.md) · [OpenAPI spec](./docs/openapi.yaml)

---

## Contents

- [Getting started](#getting-started)
- [What is built](#what-is-built)
- [Tech stack](#tech-stack)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Notable implementation decisions](#notable-implementation-decisions)
- [Accessibility](#accessibility)
- [Performance](#performance)
- [Testing](#testing)
- [Known limitations and next steps](#known-limitations-and-next-steps)

---

## Getting started

**Requirements:** Node 18.18+ (developed on Node 20) and npm 9+.

```bash
git clone <repository-url>
cd sprintdesk
npm install
npm run dev
```

The app runs at `http://localhost:5173`.

### Signing in

| Field | Value |
| --- | --- |
| Email or username | `emilys` |
| Password | `emilyspass` |

Or click **Use demo credentials** on the login screen. Any
[DummyJSON user](https://dummyjson.com/users) works — the password is that user's
`username` + `pass`.

> **Why "email or username"?** The brief asks for an email field; DummyJSON
> authenticates on `username`. The field accepts either and reduces an email to
> the part before `@`. That mapping is correct for most DummyJSON accounts but not
> all — `emily.johnson@x.dummyjson.com` maps to `emily.johnson`, whereas the
> account is `emilys` — so the form states the rule in its hint rather than
> failing mysteriously.

### Environment variables

None are required; the defaults in [`.env.example`](./.env.example) are what the
app uses. Copy it to `.env.local` to change any of them:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_DUMMYJSON_URL` | `https://dummyjson.com` | Auth provider base URL |
| `VITE_JSONPLACEHOLDER_URL` | `https://jsonplaceholder.typicode.com` | Sprint data base URL |
| `VITE_ACCESS_TOKEN_MINS` | `1` | Access-token lifetime — short on purpose, so silent refresh runs in normal use |
| `VITE_SESSION_REFRESH_DAYS` | `1` | Refresh-token lifetime without "Remember me" |
| `VITE_REMEMBER_ME_REFRESH_DAYS` | `30` | Refresh-token lifetime with "Remember me" |
| `VITE_NOTIFICATION_POLL_MS` | `15000` | Notification poll interval |

Both upstream APIs are public and unkeyed, so **there are no secrets in this
repository** and none to configure.

---

## What is built

### Authentication

- Login against `POST /auth/login` with client-side validation and typed errors.
- **Access token in memory only** (a module-scoped variable — never in
  `localStorage`); **refresh token in an expiring local-storage wrapper** that
  stores `{ value, expiresAt }` to model a real TTL.
- **Request interceptor** attaches `Authorization: Bearer …` automatically.
- **Response interceptor** performs a silent refresh on `401` and **replays the
  original request** — once, so a persistently failing endpoint cannot loop.
  Concurrent `401`s share a single in-flight refresh.
- **Session restore on reload** while the refresh token is valid, behind a
  full-screen loading state, so no route flashes before the session is known.
- Protected routes; `/login` redirects a signed-in user away and returns anyone
  else to their intended destination after login.
- Logout clears credentials and state, and redirects to `/login`.
- **Bonus:** "Remember me" (30-day simulated persistence) and a live password
  strength meter.
- **Demo affordance:** *Simulate token expiry* in the account menu discards the
  access token so the refresh-and-retry path can be observed on demand.

### Kanban sprint board

- Four columns (Backlog, In Progress, Review, Done) built from the first 30
  JSONPlaceholder todos, with live per-column counts.
- Drag to reorder within a column and to move between columns, via
  `@dnd-kit/core` with a floating `DragOverlay`.
- **Keyboard-operable dragging:** focus a card's handle, Space to pick up, arrows
  to move, Space to drop, with spoken announcements.
- Board state persists across reloads (Zustand + `localStorage`).
- Cards show priority, assignee, due date (overdue/soon highlighted), estimate
  and comment count.
- Task drawer for viewing and editing every field, plus comments.
- Create tasks (title, priority, assignee, due date, estimate, column) and delete
  them behind a confirmation dialog.
- **Bonus:** undo the last drag — including `Ctrl`/`⌘ + Z` — and filter by
  priority, assignee or free-text search.

### Analytics

- **Sprint velocity** — points committed vs completed per sprint, with a task
  count line.
- **Task status** — distribution across the four columns.
- **Priority breakdown** — stacked priority mix per column.
- **Completion trend** — daily and cumulative completions, with a date-range
  selector (bonus).
- Four summary metrics: completion rate, points completed, average cycle time,
  work at risk.
- A sortable, paginated table of the same data.
- Every number is derived from board state — nothing hardcoded, nothing fetched
  twice — so charts update the moment a card moves. Animated, responsive down to
  375px, and each chart exports to PNG (bonus).

### Notifications

- Polls `GET /posts` every 15 seconds; unseen post ids become unread
  notifications.
- Bell with unread count, panel with the latest 20, mark-one/mark-all as read,
  clear, and a live/paused indicator.
- Persisted via Zustand + `localStorage`, with seen-id tracking so dismissed
  items cannot reappear.
- **Polling stops entirely on a hidden tab** and resumes on return.
- New arrivals while the panel is closed raise a single deduplicated toast.

### Design system

Built from scratch on Tailwind: **Button/IconButton, Input, Textarea, Select,
Modal, ConfirmDialog, Drawer, Toast, DataTable, Skeleton**, plus Badge, Avatar,
Card, Checkbox, Icon, Spinner and EmptyState. Composable, responsive, keyboard
accessible, and themed through CSS custom properties so light/dark is a single
class swap.

---

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | React 18 |
| Language | TypeScript, `strict` |
| Build | Vite 5 |
| Server state | TanStack Query v5 |
| Client state | Zustand 5 (with `persist`) |
| Styling | Tailwind CSS 3 + CSS custom properties |
| Routing | React Router 6 |
| Charts | Recharts 2 |
| Drag & drop | `@dnd-kit/core` + `@dnd-kit/sortable` |
| Testing | Vitest + React Testing Library |
| APIs | DummyJSON (auth), JSONPlaceholder (data) |

No UI component library, no `react-beautiful-dnd`, no meta-framework — per the
brief.

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server with HMR |
| `npm run build` | Typecheck (`tsc -b`) then production build |
| `npm run preview` | Serve the production build locally |
| `npm test` | Run the full test suite once |
| `npm run test:watch` | Watch mode |
| `npm run test:coverage` | Coverage report |
| `npm run typecheck` | Types only |
| `npm run lint` | Lint |

---

## Project structure

```
src/
├─ app/                 Router, query client, error boundary, route fallback
├─ components/
│  ├─ ui/               Design system (no app knowledge)
│  └─ layout/           Shell, navigation, page header, theme, user menu
├─ features/
│  ├─ auth/             Login page, token service, guards, session store
│  ├─ board/            Board page, task store, dnd wiring, drawer, modals
│  ├─ analytics/        Derived selectors, chart theming, charts
│  ├─ notifications/    Polling hook, notification store, bell + panel
│  └─ dashboard/        Cross-feature overview
├─ hooks/               useToast, useFocusTrap, useScrollLock, usePageVisibility…
├─ lib/                 http, storage, format, cn, exportPng, env
├─ store/               Theme
└─ test/                Setup, API mocks, render helper
```

Feature-first, so one product change touches one directory.
[`ARCHITECTURE.md`](./ARCHITECTURE.md) explains the boundaries and the reasoning.

---

## Notable implementation decisions

**The board is client state; the API is a seed.** JSONPlaceholder cannot persist
writes, so the 30 tasks are fetched once, handed to Zustand, and the store is
authoritative from then on. `hydrate()` is a no-op afterwards, which is what stops
a refetch from silently discarding your edits. Trade-off: changes are local to the
browser — stated here rather than hidden behind a fake success toast.

**Normalised store.** `Record<id, Task>` plus per-column id arrays. Reordering
touches one array of strings, and each card subscribes to its own task, so editing
one card re-renders one card.

**One undo per drag gesture.** A cross-column drag emits several moves as the
pointer travels. Each carries a `dragId`, and the store collapses moves sharing
one into a single undo entry that restores the original position — so `⌘Z` undoes
what the user perceives as one action.

**`completedAt` is the only completion signal.** Set on entering Done, cleared on
leaving. Drag a card out of Done and it leaves the trend chart, because the charts
read the same field rather than a cached count.

**Rotating notification offset.** `?_limit=5` returns identical ids forever, so
after the first poll nothing could ever be new. `_start` advances one page per
poll to produce a real stream of arrivals from the real endpoint.

**Derived task metadata.** Todos carry no priority, estimate, due date or sprint,
so those come from a deterministic hash of the id — the same id always yields the
same card, keeping the board stable across reloads and the analytics reproducible.

---

## Accessibility

- Semantic landmarks, one `h1` per route, and a skip link to main content.
- Every control is labelled through a single `Field` component that also wires
  `aria-describedby` and `aria-invalid`; `IconButton` requires a label by type.
- `Select` implements the ARIA combobox pattern: `aria-activedescendant`, arrows,
  Home/End, Enter/Space, Escape, type-ahead.
- Modals and the drawer are `role="dialog"` `aria-modal`, trap focus, restore it
  to the opener on close, and close on Escape.
- Drag-and-drop is fully keyboard-operable with live-region announcements.
- Charts are exposed as `role="img"` with descriptions containing the real
  numbers; skeletons are hidden from assistive tech in favour of `aria-busy`.
- Column counts, filter results and toasts use polite live regions.
- A single visible focus ring across the app; `prefers-reduced-motion` respected.

## Performance

- Route-level `React.lazy` + `Suspense`. Recharts ships only with `/analytics`.
- Manual vendor chunks, so app deploys do not invalidate cached dependencies.
- `React.memo`, `useMemo` and `useCallback` on hot paths — cards, columns, chart
  wrappers, derivations — not sprinkled indiscriminately.
- Store selectors never allocate (a fresh array from a Zustand selector causes an
  infinite render loop; the integration test caught exactly that).
- No background refetching at rest; the only recurring request is the
  notification poll, which pauses on hidden tabs.
- Theme applied before first paint by an inline script — no flash of light.

Production build: ~51 kB gzipped for the React vendor chunk, ~16 kB for app code,
with charts (~113 kB gzipped) deferred to the analytics route.

---

## Testing

```bash
npm test
```

**78 tests, all passing**, in three layers:

| File | Covers |
| --- | --- |
| `hooks/useToast.test.ts` | Queueing, variants, auto-dismiss timing, dedupe, overflow eviction, stable identities |
| `features/board/store.test.ts` | `hydrate`, `addTask`, `moveTask` (within/between/clamped), `undoLastMove` (including one-undo-per-gesture), `deleteTask`, `updateTask`, comments, filters |
| `lib/http.test.ts` | Bearer attachment, opt-out, **401 → refresh → replay**, single retry cap, auth-failure signalling, network/error normalisation |
| `features/auth/token-service.test.ts` | In-memory vs stored tokens, TTL expiry, remember-me lifetime, single-flight refresh, refresh-token rejection vs network failure |
| `features/analytics/selectors.test.ts` | Status, priority, velocity, trend (including cumulative carry-in) and summary maths |
| `app/App.test.tsx` | Guarded routes, login → dashboard, invalid credentials, session restore from a refresh token, logout |
| `features/board/BoardPage.test.tsx` | Create (and validation), edit, comment, delete with confirmation, filtering, undo |

Assertions query by role and accessible name, so the suite doubles as an
accessibility regression check.

---

## Known limitations and next steps

Stated plainly, since the brief asks for it.

**Limitations**

1. **Board changes are local.** JSONPlaceholder cannot persist writes, so edits
   live in `localStorage` and do not sync across devices.
2. **Drag pointer plumbing is verified manually.** dnd-kit's pointer maths needs
   real layout, which jsdom does not compute; the reordering logic is covered at
   the store level instead of through synthetic drags.
3. **Priority, estimates, due dates and sprints are derived** from the todo id
   because the API has none. Deterministic, but not real data.
4. **The notification stream is simulated** by rotating `_start`; the endpoint has
   no real-time channel.
5. **Email → username mapping is lossy** for DummyJSON accounts whose username is
   not the email's local part (see the note in [Signing in](#signing-in)).
6. **Lighthouse figures are not included.** The build is structured for the
   targets (code splitting, no blocking work, labelled controls, contrast-checked
   tokens) but I have not run Lighthouse against a deployed URL, so I am not
   quoting numbers I have not measured.

**With more time**

1. **A real backend** — or MSW-backed persistence — to make writes durable and
   let optimistic updates with rollback replace local-only state.
2. **WebSocket notifications** behind the same store interface, so polling
   becomes a fallback rather than the mechanism.
3. **Playwright end-to-end coverage** of real pointer drags, which is the one
   gap jsdom leaves.
4. **Storybook plus `axe-core`** in CI, to pin the design system's visual and
   accessibility contracts (both listed as bonuses; the components were built to
   support it, but I prioritised behaviour and tests).
5. **Virtualised columns** for boards in the thousands — unnecessary at 30 cards,
   and premature until the data justifies it.
6. **Sprint management proper** — creating sprints, moving unfinished work
   forward, and a burndown chart alongside velocity.
