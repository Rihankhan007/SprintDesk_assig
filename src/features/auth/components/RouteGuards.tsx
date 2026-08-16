import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Icon, Spinner } from '@/components/ui';
import { useAuthStore } from '../store';

/**
 * Full-screen state shown while the refresh token is exchanged on boot. Without
 * it, a returning user would see the login page flash before being redirected
 * into the app.
 */
export function SessionLoader({ message = 'Restoring your session…' }: { message?: string }) {
  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-canvas"
      role="status"
      aria-live="polite"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white">
        <Icon name="layers" className="text-2xl" />
      </span>

      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <Spinner />
        {message}
      </p>
    </div>
  );
}

/** Gate for authenticated routes. */
export function ProtectedRoute() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'restoring' || status === 'idle') return <SessionLoader />;

  if (status !== 'authenticated') {
    // Remember where the user was headed so login can return them there.
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  return <Outlet />;
}

/** Keeps a signed-in user out of `/login`. */
export function PublicOnlyRoute() {
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'restoring' || status === 'idle') return <SessionLoader />;

  if (status === 'authenticated') {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? '/dashboard'} replace />;
  }

  return <Outlet />;
}
