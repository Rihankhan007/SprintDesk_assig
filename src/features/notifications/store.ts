import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PostDto } from './api';

export type NotificationKind = 'mention' | 'assignment' | 'review' | 'system';

export interface NotificationItem {
  id: string;
  /** Upstream post id — the identity used to decide what is "new". */
  sourceId: number;
  kind: NotificationKind;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

interface NotificationState {
  items: NotificationItem[];
  /** Every source id ever seen, so a re-poll cannot resurrect old items. */
  seenSourceIds: number[];
  /** `_start` offset for the next poll. */
  pollCursor: number;
  hasIngestedOnce: boolean;
}

interface NotificationActions {
  /** Adds any unseen posts and returns just the newly created items. */
  ingest: (posts: PostDto[]) => NotificationItem[];
  markRead: (id: string) => void;
  markAllRead: () => void
  clearAll: () => void;
  advanceCursor: (by: number) => void;
}

export type NotificationStore = NotificationState & NotificationActions;

/** The brief asks for the latest 20; older entries are dropped on ingest. */
const MAX_ITEMS = 20;
const MAX_SEEN_IDS = 200;

const KINDS: NotificationKind[] = ['mention', 'assignment', 'review', 'system'];

const KIND_TITLES: Record<NotificationKind, string> = {
  mention: 'You were mentioned',
  assignment: 'New task assigned',
  review: 'Review requested',
  system: 'Sprint update',
};

function truncate(value: string, limit: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit - 1)}…` : clean;
}

/**
 * The posts feed has no notion of notification type, so the kind is derived
 * deterministically from the post id: the same post always renders as the same
 * kind of notification.
 */
function toNotification(post: PostDto): NotificationItem {
  const kind = KINDS[post.id % KINDS.length]!;

  return {
    id: `notification-${post.id}`,
    sourceId: post.id,
    kind,
    title: KIND_TITLES[kind],
    body: truncate(post.title, 90),
    createdAt: new Date().toISOString(),
    read: false,
  };
}

export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set, get) => ({
      items: [],
      seenSourceIds: [],
      pollCursor: 0,
      hasIngestedOnce: false,

      ingest: (posts) => {
        const { seenSourceIds } = get();
        const seen = new Set(seenSourceIds);

        const fresh = posts.filter((post) => !seen.has(post.id)).map(toNotification);

        // Always record the batch as seen, even when nothing is new, so the
        // "first ingest" flag flips and the poll cursor keeps advancing.
        set((state) => ({
          items: fresh.length > 0 ? [...fresh, ...state.items].slice(0, MAX_ITEMS) : state.items,
          seenSourceIds: [...posts.map((post) => post.id), ...state.seenSourceIds].slice(
            0,
            MAX_SEEN_IDS,
          ),
          hasIngestedOnce: true,
        }));

        return fresh;
      },

      markRead: (id) =>
        set((state) => ({
          items: state.items.map((item) => (item.id === id ? { ...item, read: true } : item)),
        })),

      markAllRead: () =>
        set((state) => ({ items: state.items.map((item) => ({ ...item, read: true })) })),

      clearAll: () => set({ items: [] }),

      advanceCursor: (by) => set((state) => ({ pollCursor: (state.pollCursor + by) % 100 })),
    }),
    {
      name: 'sprintdesk.notifications',
      version: 1,
      partialize: (state) => ({
        items: state.items,
        seenSourceIds: state.seenSourceIds,
        pollCursor: state.pollCursor,
        hasIngestedOnce: state.hasIngestedOnce,
      }),
    },
  ),
);

export function selectUnreadCount(state: NotificationStore): number {
  return state.items.reduce((count, item) => (item.read ? count : count + 1), 0);
}
