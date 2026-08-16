import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { IconButton } from '@/components/ui';
import { Icon, type IconName } from '@/components/ui/Icon';
import { useAuthStore } from '@/features/auth/store';
import { NotificationBell } from '@/features/notifications/NotificationBell';
import { cn } from '@/lib/cn';
import { CURRENT_SPRINT } from '@/features/board/sprints';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/board', label: 'Sprint board', icon: 'board' },
  { to: '/analytics', label: 'Analytics', icon: 'analytics' },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {NAV_ITEMS.map((item) => (
        <li key={item.to}>
          <NavLink
            to={item.to}
            onClick={onNavigate}
            // `aria-current` is what tells assistive tech which page you are on;
            // the colour change alone would not.
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-fg-muted hover:bg-surface-raised hover:text-fg',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon name={item.icon} className={cn('text-lg', isActive && 'text-brand-600')} />
                {item.label}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

function Brand() {
  return (
    <span className="flex items-center gap-2">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
        <Icon name="layers" className="text-lg" />
      </span>
      <span className="text-sm font-semibold tracking-tight text-fg">SprintDesk</span>
    </span>
  );
}

/**
 * Application chrome for every authenticated route: a persistent sidebar on
 * large screens, an off-canvas version below `lg`, and a top bar holding the
 * notification bell, theme control and account menu.
 */
export function AppLayout() {
  const isAuthenticated = useAuthStore((state) => state.status === 'authenticated');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();

  // A route change must not leave the off-canvas nav covering the new page.
  useEffect(() => setMobileNavOpen(false), [location.pathname]);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas lg:flex-row">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col gap-6 border-r border-border bg-surface px-4 py-5 lg:flex">
        <Brand />

        <nav aria-label="Main">
          <NavItems />
        </nav>

        <div className="mt-auto rounded-card bg-canvas p-3">
          <p className="text-xs font-medium text-fg">{CURRENT_SPRINT.name}</p>
          <p className="mt-0.5 text-[11px] text-fg-subtle">
            Ends {new Date(CURRENT_SPRINT.endDate).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            })}
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-surface/90 px-4 backdrop-blur">
          <div className="flex items-center gap-2 lg:hidden">
            <IconButton
              icon="menu"
              label="Open navigation"
              aria-expanded={mobileNavOpen}
              onClick={() => setMobileNavOpen(true)}
            />
            <Brand />
          </div>

          <div className="ml-auto flex items-center gap-1">
            <NotificationBell enabled={isAuthenticated} />
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>

        <main id="main-content" className="flex min-w-0 flex-1 flex-col p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Off-canvas navigation below `lg` */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40 animate-fade-in"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />

          <nav
            aria-label="Main"
            className="relative flex h-full w-64 flex-col gap-6 border-r border-border bg-surface px-4 py-5 animate-slide-in-right"
          >
            <div className="flex items-center justify-between">
              <Brand />
              <IconButton
                icon="close"
                label="Close navigation"
                size="sm"
                onClick={() => setMobileNavOpen(false)}
              />
            </div>

            <NavItems onNavigate={() => setMobileNavOpen(false)} />
          </nav>
        </div>
      ) : null}
    </div>
  );
}
