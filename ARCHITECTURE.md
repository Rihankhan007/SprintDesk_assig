# SprintDesk — architecture

A record of how the application is put together and, more importantly, *why* it
is put together that way. Where a decision had a credible alternative, the
alternative and the reason for rejecting it are stated.

---

## 1. Shape of the codebase

The top-level split is **feature-first**, not type-first. A file's location is
determined by the product concern it serves, so a change to the board touches one
directory instead of five parallel `components/`, `hooks/`, `store/` trees.

```
src/
├─ app/                 Composition root: router, query client, error boundary
├─ components/
│  ├─ ui/               Design system — knows nothing about SprintDesk
│  └─ layout/           App chrome: shell, nav, page header, theme, user menu
├─ features/
│  ├─ auth/             Login, token service, guards, session store
│  ├─ board/            Kanban board, task store, dnd wiring, drawer, modals
│  ├─ analytics/        Derived selectors, chart theming, chart components
│  ├─ notifications/    Polling, notification store, bell + panel
│  └─ dashboard/        Cross-feature overview page
├─ hooks/               Cross-cutting hooks (toast, focus trap, visibility…)
├─ lib/                 Framework-free utilities (http, storage, format, cn)
├─ store/               Truly global client state (theme)
└─ test/                Setup, API mocks, provider-aware render helper
```

Two rules keep this from decaying:

1. **`components/ui` may not import from `features/`.** The design system is
   reusable precisely because it has no knowledge of tasks or sprints.
2. **Cross-feature reads go through an exported selector, never a store's
   internals.** The dashboard composes `features/analytics/selectors` and
   `features/board/store`; it does not reach into either's implementation.

---

## 2. State: four kinds, four homes

The central design question in this app is *what owns what*. Conflating server
state with client state is the usual source of bugs here, so the boundaries are
explicit.

| Kind of state | Owner | Examples | Why there |
| --- | --- | --- | --- |
| **Server state** | TanStack Query | Initial 30 todos, users, polled posts | Caching, retry, in-flight de-duplication and interval polling are its job |
| **Client domain state** | Zustand (persisted) | Tasks, column order, comments, notifications | Survives reload, mutated locally far more often than it is fetched |
| **Global UI state** | Zustand (persisted) | Theme mode | Read by many components, must outlive a reload |
| **Local UI state** | `useState` | Open drawer, dialog visibility, draft form values | Nothing outside the subtree cares |

### The board is client state, not server state

JSONPlaceholder is read-only: a `PATCH` returns a plausible response and stores
nothing. So SprintDesk fetches the 30 tasks **once**, hands them to the Zustand
store, and treats the store as authoritative from then on.

```
TanStack Query ──fetch once──▶ hydrate() ──▶ Zustand board store ──▶ UI
   (server state)                              (source of truth)
                                                     │
                                                localStorage
```

`hydrate()` is a no-op once the board has been hydrated. That single guard is
what prevents a refetch from silently deleting a user's edits — the failure mode
a naive `useEffect(() => setTasks(data))` would produce on every remount.

The cost is honest and documented: local changes never reach a server, and
"Resync" is offered as an explicit user action rather than pretending writes
persist.

### Normalised, not nested

```ts
tasks:       Record<string, Task>          // lookup by id
columnOrder: Record<ColumnId, string[]>    // order per column
```

Reordering mutates one array of strings, not a nested list of task objects. This
pays off directly in rendering: a column renders *ids*, and each `TaskCard`
subscribes to its own task, so editing one card re-renders one card rather than
the whole board.

---

## 3. Authentication

Three modules with sharply separated jobs, which is what makes the flow testable:

| Module | Responsibility |
| --- | --- |
| `lib/http.ts` | Generic fetch client + interceptors. Knows about tokens only through an injected `AuthHooks` interface — no app imports |
| `features/auth/token-service.ts` | Credential lifecycle: in-memory access token, expiring refresh token, single-flight refresh |
| `features/auth/store.ts` | React-facing session state: `status`, `user`, login/logout |

### Where each token lives

- **Access token → a module-scoped variable.** Never in `localStorage`, so it is
  not readable from devtools and not harvestable by a script that scrapes
  storage. It dies with the tab, which is the point.
- **Refresh token → expiring local-storage wrapper.** Surviving a reload is its
  entire purpose. `localStorage` has no TTL, so every entry is written as
  `{ value, expiresAt }`; reading an expired entry deletes it and reports a miss.
  That is what makes "the session persists only while the refresh token is valid"
  a real, testable behaviour rather than an aspiration.
- **Session user → derived, never persisted.** It is rebuilt from `/auth/me`
  after a successful refresh, so a stale user object cannot outlive its
  credentials.

### Silent refresh and replay

```
request ──▶ attach Bearer ──▶ 401? ──no──▶ resolve
                               │
                              yes
                               ▼
                     tokenService.refresh()   ◀── single-flight
                               │
                    ┌──────────┴──────────┐
                 new token              null
                    │                     │
             replay once            onAuthFailure()
                    │                     │
             401 again? ──▶ logout   clear + redirect /login
```

Design points:

- **One replay, ever.** An endpoint that returns `401` even with a fresh token
  cannot spin the client into an infinite refresh loop.
- **Single-flight refresh.** Board and user requests failing together produce one
  refresh call; every caller awaits the same promise.
- **Login and refresh opt out** (`auth: false`), so a bad password cannot trigger
  a refresh attempt.
- **Network failures are not auth failures.** A dropped connection resolves to
  `null` without clearing credentials, so a tunnel does not end the session.

A "Simulate token expiry" action in the account menu discards the in-memory
access token, making the whole path demonstrable on demand instead of requiring
the reviewer to wait out a timer.

### Route protection

`ProtectedRoute` renders one of three things based on `status`: a full-screen
loader while `restoring`, a redirect to `/login` (remembering the attempted
path in location state) when unauthenticated, or the route. `PublicOnlyRoute`
inverts it and returns a signed-in user to their intended destination. Both
render the same loader during restore, so no route flashes before the session is
known.

---

## 4. Drag and drop

`@dnd-kit/core` + `@dnd-kit/sortable`, with a `DragOverlay` for the floating card.

**Cross-column moves are applied during `onDragOver`** so the placeholder appears
in the destination column while the pointer is still down. Same-column reordering
is left to `onDragEnd`, since dnd-kit's sortable strategy already animates that
preview — doing both in `dragOver` produces jitter.

That creates a problem for undo: one gesture emits several store mutations, so a
naive "undo last move" would only revert the final hop. The fix is a **drag
identity**: `onDragStart` mints a `dragId`, every move carries it, and the store
merges consecutive moves that share one into a single undo entry preserving the
*original* origin. One gesture, one undo — verified by test.

**Keyboard accessibility** was designed in, not bolted on. The drag activator is
a dedicated handle button (not the whole card), because the card also has a
clickable title that opens the drawer; overloading one element with both
behaviours breaks one of them. With `KeyboardSensor` a card can be picked up with
Space, moved with arrows and dropped with Space, and custom `announcements` speak
each transition through a live region.

---

## 5. Analytics

Every figure is derived from board state at render time:

```
Zustand board store ──▶ flattenBoard() ──▶ pure selectors ──▶ Recharts
```

The selectors in `features/analytics/selectors.ts` are pure functions of
`Task[]`, which means they are unit-testable without React, a store or a mock —
and the charts cannot drift out of sync with the board, because there is no
second copy of the data. Aggregates are deliberately *not* stored: a stored
`completedCount` would need invalidating on every mutation, and would eventually
disagree with the board.

`completedAt` is the single source of truth for "done and when". Entering Done
stamps it; leaving Done clears it. So dragging a card out of Done removes it from
the trend chart, which is the honest behaviour.

Chart colours are literals per theme rather than the CSS custom properties used
everywhere else, because SVG attributes cannot resolve `var()` tokens. Each chart
is wrapped in a figure with `role="img"` and a description stating the actual
numbers, since a `<path>` soup is meaningless to a screen reader.

---

## 6. Notifications

Polling via TanStack Query's `refetchInterval`, with two details that matter:

1. **The poll offset lives in a ref, not the query key.** If `_start` were part
   of the key, advancing it would trigger an immediate refetch and the poll would
   run at network speed instead of once per interval.
2. **Hidden tabs stop the timer entirely** (`refetchInterval: false`), rather than
   fetching and discarding. Resumption is automatic on the next visibility
   change.

`_start` rotates because `/posts?_limit=5` returns identical ids forever;
without rotation "new id ⇒ new notification" could never fire twice. Identity is
tracked in a `seenSourceIds` list so a re-poll cannot resurrect a dismissed item,
and arrivals while the panel is closed raise one deduplicated toast instead of a
stack of five.

---

## 7. Design system

Seven primitives (Button, Input/Textarea, Select, Modal, Toast, DataTable,
Skeleton) plus supporting pieces (Badge, Avatar, Card, Checkbox, Drawer, Icon,
Spinner, EmptyState), all built on Tailwind with no component library.

Accessibility decisions that shaped the API:

- **`Field` owns labelling.** Every control routes label, hint and error through
  one component, so `aria-describedby` and `aria-invalid` cannot be forgotten at
  a call site.
- **`IconButton` requires a `label`.** An icon-only control has no visible text,
  so the type system refuses to let you ship an unnamed one.
- **`Select` is a real ARIA combobox** — roving `aria-activedescendant`, arrows,
  Home/End, Enter/Space, Escape and type-ahead — because a native `<select>`
  cannot render the swatches and descriptions the board needs.
- **Overlays share `useFocusTrap` + `useScrollLock`.** Focus is trapped while
  open and returned to the opener on close; the scroll lock is reference-counted
  so a dialog opened from a drawer does not release it early.
- **Theming is one class swap.** Tokens are CSS custom properties, so no
  component branches on light/dark, and an inline script in `index.html` applies
  the stored theme before first paint (no flash).

`buttonStyles()` is exported separately so a router `<Link>` can look like a
button without an `asChild` mechanism — which avoids the nested-interactive
element trap of rendering a `<button>` around an `<a>`.

---

## 8. Performance

- **Route-level code splitting.** Every route is `React.lazy`. Recharts (≈420 kB
  raw) ships only to `/analytics`; a user who never opens it never downloads it.
  Vendor chunks are split so app deploys do not invalidate cached dependencies.
- **Subscription granularity over memo everywhere.** The store is normalised so
  each card subscribes to its own task; that removes re-renders at the source
  rather than papering over them. `React.memo` is applied to genuinely hot
  components (`TaskCard`, `BoardColumn`, chart wrappers) and `useMemo` to real
  derivations, not to every value.
- **A store selector must never allocate.** Zustand compares results with
  `Object.is`, so a selector returning a fresh array re-renders forever. Board
  flattening therefore happens in a `useMemo` over the stable `tasks` and
  `columnOrder` references. *This was caught by the integration test rather than
  by review — which is the argument for having one.*
- **Idle network at rest.** `refetchOnWindowFocus` is off and board data has an
  infinite `staleTime`, because the store is the source of truth. The only
  recurring request is the notification poll, which pauses when hidden.
- **Skeletons mirror final layout**, so content does not jump when data lands.

---

## 9. Testing strategy

78 tests across three levels, chosen for where each finds the most bugs per line:

| Level | Target | Rationale |
| --- | --- | --- |
| **Unit (pure)** | Analytics selectors, formatters | Cheap, exhaustive, no framework needed |
| **Unit (stateful)** | Board store, token service, `useToast`, HTTP interceptor | The reducer-like core where an edge case is a data-loss bug |
| **Integration (RTL)** | Login → dashboard, session restore, logout, board CRUD | Only place that exercises routing, guards and stores together |

The interceptor tests inject `fetch` and `AuthHooks` rather than mocking modules,
which keeps them fast and free of hoisting subtleties. Drag-and-drop is verified
at the store level because dnd-kit's pointer maths depends on layout jsdom does
not compute; the reordering *logic* is fully covered, the pointer plumbing is
verified manually.

Queries are asserted by role and accessible name almost everywhere, so the tests
double as an accessibility check: a control that loses its name breaks a test.

---

## 10. Trade-offs, stated plainly

| Decision | Cost accepted | Why it was still right |
| --- | --- | --- |
| Board mutations are local-only | No cross-device sync | Upstream API cannot persist; faking success would be dishonest UX |
| Derived task metadata (priority, dates) | Not "real" data | The API provides none, and a deterministic hash keeps the board reproducible |
| Rotating `_start` for notifications | Not literally the documented URL | Otherwise no notification is ever new after the first poll |
| Hand-rolled icons and Select | More code to own | Icon and UI libraries were out of scope per the brief |
| Chart colours as literals | Duplicated with CSS tokens | SVG cannot resolve CSS custom properties |
| One `dragId` per gesture | Extra field on the move payload | Makes "undo last drag" mean what a user expects |
