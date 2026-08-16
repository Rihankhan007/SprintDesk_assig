import { env } from '@/lib/env';
import { ApiError } from '@/lib/http';
import { DAY_MS, expiringStorage } from '@/lib/storage';
import type { RefreshResponse } from './types';

const REFRESH_TOKEN_KEY = 'auth.refreshToken';
const REMEMBER_ME_KEY = 'auth.rememberMe';

/**
 * Owns the credential lifecycle, deliberately outside of React and outside of
 * the HTTP client:
 *
 *  - the access token lives in a module-local variable only, so it is never
 *    readable from devtools storage or by an XSS payload that scrapes
 *    localStorage;
 *  - the refresh token goes to the expiring-storage simulation, because
 *    surviving a page reload is its entire purpose;
 *  - `refresh()` is single-flight, so a burst of parallel 401s produces exactly
 *    one refresh call and every caller waits on the same promise.
 *
 * It talks to the network with bare `fetch` rather than the app's HTTP client:
 * the client's 401 handler calls into this module, and reusing it here would
 * create a refresh loop.
 */

let accessToken: string | null = null;
let inFlightRefresh: Promise<string | null> | null = null;

type Listener = () => void;
const sessionEndedListeners = new Set<Listener>();

function refreshTokenTtl(rememberMe: boolean): number {
  return (rememberMe ? env.rememberMeRefreshTokenDays : env.sessionRefreshTokenDays) * DAY_MS;
}

function readToken(payload: RefreshResponse): { access: string; refresh: string | null } | null {
  const access = payload.accessToken ?? payload.token;
  if (!access) return null;
  return { access, refresh: payload.refreshToken ?? null };
}

export const tokenService = {
  getAccessToken(): string | null {
    return accessToken;
  },

  setAccessToken(token: string | null): void {
    accessToken = token;
  },

  getRefreshToken(): string | null {
    return expiringStorage.get<string>(REFRESH_TOKEN_KEY);
  },

  /** Remaining refresh-token lifetime in ms — surfaced in the UI as session info. */
  getRefreshTokenTtl(): number | null {
    return expiringStorage.ttl(REFRESH_TOKEN_KEY);
  },

  isRememberMeEnabled(): boolean {
    return expiringStorage.get<boolean>(REMEMBER_ME_KEY) ?? false;
  },

  persistSession(tokens: { accessToken: string; refreshToken: string | null }, rememberMe: boolean): void {
    accessToken = tokens.accessToken;
    const ttl = refreshTokenTtl(rememberMe);

    if (tokens.refreshToken) {
      expiringStorage.set(REFRESH_TOKEN_KEY, tokens.refreshToken, ttl);
    }
    expiringStorage.set(REMEMBER_ME_KEY, rememberMe, ttl);
  },

  clear(): void {
    accessToken = null;
    inFlightRefresh = null;
    expiringStorage.remove(REFRESH_TOKEN_KEY);
    expiringStorage.remove(REMEMBER_ME_KEY);
  },

  /**
   * Drops the in-memory access token while keeping the refresh token intact.
   * Used by the "simulate expiry" affordance so the silent-refresh path can be
   * demonstrated without waiting for the real token to lapse.
   */
  expireAccessToken(): void {
    accessToken = null;
  },

  onSessionEnded(listener: Listener): () => void {
    sessionEndedListeners.add(listener);
    return () => sessionEndedListeners.delete(listener);
  },

  notifySessionEnded(): void {
    this.clear();
    for (const listener of sessionEndedListeners) listener();
  },

  /**
   * Exchanges the stored refresh token for a fresh access token. Resolves with
   * `null` when the session cannot be recovered, which the HTTP client turns
   * into a logout instead of an endless retry.
   */
  async refresh(): Promise<string | null> {
    if (inFlightRefresh) return inFlightRefresh;

    const refreshToken = this.getRefreshToken();
    if (!refreshToken) return null;

    inFlightRefresh = (async () => {
      try {
        const response = await fetch(`${env.dummyJsonUrl}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken, expiresInMins: env.accessTokenMins }),
        });

        if (!response.ok) {
          // The refresh token itself is dead — no recovery is possible.
          if (response.status === 401 || response.status === 403) this.clear();
          return null;
        }

        const payload = (await response.json()) as RefreshResponse;
        const tokens = readToken(payload);
        if (!tokens) return null;

        accessToken = tokens.access;
        if (tokens.refresh) {
          // Rotate, preserving whatever lifetime the original choice implied.
          expiringStorage.set(
            REFRESH_TOKEN_KEY,
            tokens.refresh,
            refreshTokenTtl(this.isRememberMeEnabled()),
          );
        }

        return tokens.access;
      } catch (error) {
        // A network blip must not destroy a still-valid session.
        if (error instanceof ApiError && !error.isNetworkError) this.clear();
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();

    return inFlightRefresh;
  },
};
