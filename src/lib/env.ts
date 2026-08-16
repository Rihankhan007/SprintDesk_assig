function readNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * All tunables live here so behaviour that is awkward to reproduce by hand
 * (short token lifetimes, poll intervals) can be changed from `.env` during a
 * demo without touching code.
 */
export const env = {
  dummyJsonUrl: import.meta.env.VITE_DUMMYJSON_URL ?? 'https://dummyjson.com',
  jsonPlaceholderUrl:
    import.meta.env.VITE_JSONPLACEHOLDER_URL ?? 'https://jsonplaceholder.typicode.com',

  /**
   * DummyJSON lets the caller choose the access-token lifetime. A deliberately
   * short default means the silent-refresh path is exercised during normal use
   * instead of only in tests.
   */
  accessTokenMins: readNumber(import.meta.env.VITE_ACCESS_TOKEN_MINS, 1),

  /** Refresh-token lifetime when "Remember me" is off / on. */
  sessionRefreshTokenDays: readNumber(import.meta.env.VITE_SESSION_REFRESH_DAYS, 1),
  rememberMeRefreshTokenDays: readNumber(import.meta.env.VITE_REMEMBER_ME_REFRESH_DAYS, 30),

  notificationPollMs: readNumber(import.meta.env.VITE_NOTIFICATION_POLL_MS, 15_000),
} as const;
