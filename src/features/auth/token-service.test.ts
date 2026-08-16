import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY_MS } from '@/lib/storage';
import { tokenService } from './token-service';

const REFRESH_URL = 'https://dummyjson.com/auth/refresh';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('tokenService', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    tokenService.clear();
    localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('session persistence', () => {
    it('keeps the access token in memory and only the refresh token in storage', () => {
      tokenService.persistSession({ accessToken: 'access-1', refreshToken: 'refresh-1' }, false);

      expect(tokenService.getAccessToken()).toBe('access-1');
      expect(tokenService.getRefreshToken()).toBe('refresh-1');

      // The access token must not be recoverable from storage.
      expect(JSON.stringify(localStorage)).not.toContain('access-1');
      expect(JSON.stringify(localStorage)).toContain('refresh-1');
    });

    it('applies a 30-day lifetime when "Remember me" is enabled', () => {
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'r' }, true);

      const ttl = tokenService.getRefreshTokenTtl() ?? 0;
      expect(ttl).toBeGreaterThan(29 * DAY_MS);
      expect(ttl).toBeLessThanOrEqual(30 * DAY_MS);
      expect(tokenService.isRememberMeEnabled()).toBe(true);
    });

    it('expires the stored refresh token once its lifetime elapses', () => {
      vi.useFakeTimers();
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'r' }, false);

      vi.advanceTimersByTime(DAY_MS - 1000);
      expect(tokenService.getRefreshToken()).toBe('r');

      vi.advanceTimersByTime(2000);
      expect(tokenService.getRefreshToken()).toBeNull();
      vi.useRealTimers();
    });

    it('clears both tokens on logout', () => {
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'r' }, true);

      tokenService.clear();

      expect(tokenService.getAccessToken()).toBeNull();
      expect(tokenService.getRefreshToken()).toBeNull();
    });

    it('discards only the access token when simulating expiry', () => {
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'r' }, false);

      tokenService.expireAccessToken();

      expect(tokenService.getAccessToken()).toBeNull();
      expect(tokenService.getRefreshToken()).toBe('r');
    });
  });

  describe('refresh', () => {
    it('exchanges the refresh token and rotates both tokens', async () => {
      tokenService.persistSession({ accessToken: 'old-access', refreshToken: 'old-refresh' }, false);
      fetchMock.mockResolvedValue(
        jsonResponse({ accessToken: 'new-access', refreshToken: 'new-refresh' }),
      );

      const token = await tokenService.refresh();

      expect(token).toBe('new-access');
      expect(tokenService.getAccessToken()).toBe('new-access');
      expect(tokenService.getRefreshToken()).toBe('new-refresh');

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(REFRESH_URL);
      expect(String(init.body)).toContain('old-refresh');
    });

    it('de-duplicates concurrent refreshes into a single network call', async () => {
      tokenService.persistSession({ accessToken: 'old', refreshToken: 'r' }, false);
      fetchMock.mockResolvedValue(jsonResponse({ accessToken: 'new', refreshToken: 'r2' }));

      const [first, second, third] = await Promise.all([
        tokenService.refresh(),
        tokenService.refresh(),
        tokenService.refresh(),
      ]);

      expect([first, second, third]).toEqual(['new', 'new', 'new']);
      expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('returns null without a request when no refresh token is stored', async () => {
      await expect(tokenService.refresh()).resolves.toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('destroys the session when the refresh token is rejected', async () => {
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'dead' }, false);
      fetchMock.mockResolvedValue(jsonResponse({ message: 'Invalid refresh token' }, 401));

      await expect(tokenService.refresh()).resolves.toBeNull();
      expect(tokenService.getRefreshToken()).toBeNull();
    });

    it('keeps the session intact when the refresh call fails at the network level', async () => {
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'r' }, false);
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await expect(tokenService.refresh()).resolves.toBeNull();
      // A flaky connection must not force the user to sign in again.
      expect(tokenService.getRefreshToken()).toBe('r');
    });

    it('accepts the legacy `token` field as well as `accessToken`', async () => {
      tokenService.persistSession({ accessToken: 'a', refreshToken: 'r' }, false);
      fetchMock.mockResolvedValue(jsonResponse({ token: 'legacy-access' }));

      await expect(tokenService.refresh()).resolves.toBe('legacy-access');
    });

    it('notifies listeners when the session ends', () => {
      const listener = vi.fn();
      const unsubscribe = tokenService.onSessionEnded(listener);

      tokenService.notifySessionEnded();
      expect(listener).toHaveBeenCalledOnce();

      unsubscribe();
      tokenService.notifySessionEnded();
      expect(listener).toHaveBeenCalledOnce();
    });
  });
});
