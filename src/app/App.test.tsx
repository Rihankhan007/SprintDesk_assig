import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';
import { useAuthStore } from '@/features/auth/store';
import { tokenService } from '@/features/auth/token-service';
import { useBoardStore } from '@/features/board/store';
import { useNotificationStore } from '@/features/notifications/store';
import { useToastStore } from '@/hooks/useToast';
import { mockApi } from '@/test/apiMocks';
import { queryClient } from './queryClient';

/**
 * Integration coverage for the pieces that only exist when the app is assembled:
 * route guards, the login → dashboard redirect, session restore from a refresh
 * token, and logout. Everything below the network boundary is real.
 */

function resetAppState() {
  queryClient.clear();
  tokenService.clear();
  useAuthStore.setState({ status: 'restoring', user: null, error: null, isSubmitting: false });
  useBoardStore.getState().reset();
  useNotificationStore.setState({ items: [], seenSourceIds: [], pollCursor: 0, hasIngestedOnce: false });
  useToastStore.getState().dismissAll();
  localStorage.clear();
  window.history.pushState({}, '', '/');
}

describe('SprintDesk app', () => {
  beforeEach(resetAppState);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('redirects an unauthenticated visitor to the login page', async () => {
    mockApi();
    render(<App />);

    expect(
      await screen.findByRole('heading', { name: /sign in to your workspace/i }),
    ).toBeInTheDocument();
    // The dashboard must not be reachable without a session.
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
  });

  it('signs in, lands on the dashboard and renders board-derived metrics', async () => {
    mockApi();
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /use demo credentials/i }));
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('heading', { level: 1, name: /good (morning|afternoon|evening), emily/i })).toBeInTheDocument();

    // 3 mocked todos are mapped into the board and summarised on the dashboard.
    const metrics = screen.getByRole('region', { name: /sprint metrics/i });
    expect(within(metrics).getByText('3')).toBeInTheDocument();
  });

  it('surfaces a server rejection without leaving the login page', async () => {
    mockApi({ loginStatus: 400 });
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByLabelText(/email or username/i), 'nobody');
    // The label carries a required marker, so match on its prefix.
    await user.type(screen.getByLabelText(/^password/i), 'wrong-password');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid credentials/i);
    expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument();
  });

  it('validates the form before making a request', async () => {
    const fetchMock = mockApi();
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /^sign in$/i }));

    expect(await screen.findByText(/enter your email or username/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('/auth/login'),
      expect.anything(),
    );
  });

  it('restores a session from a valid refresh token on reload', async () => {
    mockApi({ refreshSucceeds: true });
    tokenService.persistSession({ accessToken: 'access-token', refreshToken: 'refresh-token' }, true);
    tokenService.expireAccessToken();

    window.history.pushState({}, '', '/board');
    render(<App />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /sprint board/i }),
    ).toBeInTheDocument();
    // Columns appear once the mocked todos have been fetched and hydrated.
    expect(await screen.findByRole('heading', { name: 'Backlog' })).toBeInTheDocument();
  });

  it('clears the session and returns to login on sign out', async () => {
    mockApi({ refreshSucceeds: true });
    tokenService.persistSession({ accessToken: 'access-token', refreshToken: 'refresh-token' }, false);

    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('button', { name: /emily johnson/i }));
    await user.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /sign in to your workspace/i })).toBeInTheDocument(),
    );
    expect(tokenService.getRefreshToken()).toBeNull();
  });
});
