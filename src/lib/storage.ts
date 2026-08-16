/**
 * Local-storage simulation used for the refresh token.
 *
 * Everything is namespaced and written as `{ value, expiresAt }` so we can
 * model a real refresh-token lifetime (1 day, or 30 days with "Remember me")
 * on top of localStorage, which has no native expiry. Reads of an expired
 * entry delete it and behave as a cache miss, which is what makes
 * "session survives refresh only while the refresh token is valid" testable.
 *
 * Every access is guarded because localStorage throws in private-mode Safari
 * and in SSR-ish/test environments where it may be unavailable.
 */

const NAMESPACE = 'sprintdesk';

type StoredEnvelope<T> = {
  value: T;
  /** Epoch ms, or `null` for entries that never expire. */
  expiresAt: number | null;
};

function key(name: string): string {
  return `${NAMESPACE}.${name}`;
}

function backend(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export const expiringStorage = {
  get<T>(name: string): T | null {
    const store = backend();
    if (!store) return null;

    try {
      const raw = store.getItem(key(name));
      if (!raw) return null;

      const envelope = JSON.parse(raw) as StoredEnvelope<T>;
      if (envelope.expiresAt !== null && envelope.expiresAt <= Date.now()) {
        store.removeItem(key(name));
        return null;
      }

      return envelope.value;
    } catch {
      // Corrupt entry — drop it rather than crashing the app on boot.
      this.remove(name);
      return null;
    }
  },

  set<T>(name: string, value: T, ttlMs?: number): void {
    const store = backend();
    if (!store) return;

    const envelope: StoredEnvelope<T> = {
      value,
      expiresAt: typeof ttlMs === 'number' ? Date.now() + ttlMs : null,
    };

    try {
      store.setItem(key(name), JSON.stringify(envelope));
    } catch {
      // Quota exceeded or storage disabled: the app still works in-memory.
    }
  },

  /** Remaining lifetime in ms, or `null` when absent/expired/non-expiring. */
  ttl(name: string): number | null {
    const store = backend();
    if (!store) return null;

    try {
      const raw = store.getItem(key(name));
      if (!raw) return null;

      const envelope = JSON.parse(raw) as StoredEnvelope<unknown>;
      if (envelope.expiresAt === null) return null;

      const remaining = envelope.expiresAt - Date.now();
      return remaining > 0 ? remaining : null;
    } catch {
      return null;
    }
  },

  remove(name: string): void {
    backend()?.removeItem(key(name));
  },
};

export const DAY_MS = 24 * 60 * 60 * 1000;
