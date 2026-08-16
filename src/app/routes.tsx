import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { Icon, buttonStyles } from '@/components/ui';
import { Link } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute, SessionLoader } from '@/features/auth/components/RouteGuards';
import { RouteFallback } from './RouteFallback';

/**
 * Every route is code-split. The login screen is a separate chunk from the
 * authenticated app, so a first-time visitor downloads only the login bundle,
 * and charts (Recharts) never load for someone who only uses the board.
 */
const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const BoardPage = lazy(() => import('@/features/board/BoardPage'));
const AnalyticsPage = lazy(() => import('@/features/analytics/AnalyticsPage'));

function NotFoundPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-canvas text-fg-subtle">
        <Icon name="search" className="text-2xl" />
      </span>
      <h1 className="text-lg font-semibold text-fg">Page not found</h1>
      <p className="max-w-sm text-sm text-fg-muted">
        The page you were looking for does not exist or has moved.
      </p>
      <Link to="/dashboard" className={buttonStyles({ className: 'mt-2' })}>
        Back to dashboard
      </Link>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route
          path="/login"
          element={
            <Suspense fallback={<SessionLoader message="Loading sign-in…" />}>
              <LoginPage />
            </Suspense>
          }
        />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route
            path="/dashboard"
            element={
              <Suspense fallback={<RouteFallback label="Loading dashboard…" />}>
                <DashboardPage />
              </Suspense>
            }
          />
          <Route
            path="/board"
            element={
              <Suspense fallback={<RouteFallback label="Loading sprint board…" />}>
                <BoardPage />
              </Suspense>
            }
          />
          <Route
            path="/analytics"
            element={
              <Suspense fallback={<RouteFallback label="Loading analytics…" />}>
                <AnalyticsPage />
              </Suspense>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
