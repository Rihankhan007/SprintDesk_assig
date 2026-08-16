import { create } from 'zustand';
import { ApiError } from '@/lib/http';
import { login as loginRequest, fetchCurrentUser } from './api';
import { tokenService } from './token-service';
import type { AuthStatus, AuthUser, LoginCredentials } from './types';

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  error: string | null;
  /** True while a login request is in flight. */
  isSubmitting: boolean;
}

interface AuthActions {
  login: (credentials: LoginCredentials) => Promise<boolean>;
  logout: () => void;
  /** Runs once on boot: rebuilds the session from a still-valid refresh token. */
  restoreSession: () => Promise<void>;
  clearError: () => void;
}

const initialState: AuthState = {
  status: 'restoring',
  user: null,
  error: null,
  isSubmitting: false,
};

/**
 * Session state is intentionally *not* persisted: it is derived from the
 * refresh token on boot, so there is a single source of truth for
 * "am I signed in" and no way for a stale user object to outlive its
 * credentials.
 */
export const useAuthStore = create<AuthState & AuthActions>()((set, get) => ({
  ...initialState,

  login: async (credentials) => {
    set({ isSubmitting: true, error: null });

    try {
      const response = await loginRequest(credentials);
      const accessToken = response.accessToken ?? response.token;

      if (!accessToken) {
        set({ isSubmitting: false, error: 'Login succeeded but no token was returned.' });
        return false;
      }

      tokenService.persistSession(
        { accessToken, refreshToken: response.refreshToken ?? null },
        credentials.rememberMe,
      );

      const { accessToken: _accessToken, refreshToken: _refreshToken, token: _token, ...user } =
        response;

      set({ status: 'authenticated', user, error: null, isSubmitting: false });
      return true;
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.isNetworkError
            ? 'Unable to reach the server. Check your connection and try again.'
            : error.status === 400 || error.status === 401
              ? 'Invalid credentials. Please check your email and password.'
              : error.message
          : 'Something went wrong. Please try again.';

      set({ status: 'unauthenticated', user: null, error: message, isSubmitting: false });
      return false;
    }
  },

  logout: () => {
    tokenService.clear();
    set({ status: 'unauthenticated', user: null, error: null, isSubmitting: false });
  },

  restoreSession: async () => {
    if (get().status === 'authenticated') return;
    set({ status: 'restoring' });

    if (!tokenService.getRefreshToken()) {
      set({ status: 'unauthenticated', user: null });
      return;
    }

    const accessToken = await tokenService.refresh();
    if (!accessToken) {
      tokenService.clear();
      set({ status: 'unauthenticated', user: null });
      return;
    }

    try {
      const user = await fetchCurrentUser();
      set({ status: 'authenticated', user, error: null });
    } catch {
      tokenService.clear();
      set({ status: 'unauthenticated', user: null });
    }
  },

  clearError: () => set({ error: null }),
}));

/**
 * When the HTTP client gives up on a request (refresh token rejected or
 * missing), the store must follow. Registered at module scope so the wiring
 * exists regardless of which component mounts first.
 */
tokenService.onSessionEnded(() => {
  useAuthStore.setState({
    status: 'unauthenticated',
    user: null,
    error: 'Your session expired. Please sign in again.',
    isSubmitting: false,
  });
});
