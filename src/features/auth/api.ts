import { dummyJsonClient } from '@/api/clients';
import { env } from '@/lib/env';
import type { AuthUser, LoginCredentials, LoginResponse } from './types';

/**
 * DummyJSON authenticates on `username`. The login form asks for an email
 * because that is what the brief specifies, so an email is mapped to its local
 * part (`emily.johnson@x.dummyjson.com` → `emilys` is the documented demo
 * account, so the mapping is surfaced as a hint in the UI rather than guessed).
 */
function toUsername(identifier: string): string {
  const trimmed = identifier.trim();
  const atIndex = trimmed.indexOf('@');
  return atIndex > 0 ? trimmed.slice(0, atIndex) : trimmed;
}

export async function login(credentials: LoginCredentials): Promise<LoginResponse> {
  return dummyJsonClient.post<LoginResponse>(
    '/auth/login',
    {
      username: toUsername(credentials.identifier),
      password: credentials.password,
      expiresInMins: env.accessTokenMins,
    },
    // The login request has no token to attach and must not trigger a refresh.
    { auth: false },
  );
}

/** Validates the current access token and returns the canonical user record. */
export async function fetchCurrentUser(): Promise<AuthUser> {
  return dummyJsonClient.get<AuthUser>('/auth/me');
}
