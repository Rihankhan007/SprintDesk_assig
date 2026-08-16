import { useCallback, useRef, useState } from 'react';
import { Avatar, Badge, Button, Icon } from '@/components/ui';
import { useAuthStore } from '@/features/auth/store';
import { tokenService } from '@/features/auth/token-service';
import { useToast } from '@/hooks/useToast';
import { useOutsideClick } from '@/hooks/useOutsideClick';

function formatRemaining(ms: number | null): string {
  if (ms === null) return 'session only';

  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 24) return `${Math.floor(hours / 24)}d remaining`;
  if (hours >= 1) return `${hours}h remaining`;
  return `${Math.max(1, Math.round(ms / 60_000))}m remaining`;
}

export function UserMenu() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const { info } = useToast();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);
  useOutsideClick(containerRef, open, close);

  if (!user) return null;

  const fullName = `${user.firstName} ${user.lastName}`;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 transition-colors hover:bg-surface-raised"
      >
        <Avatar name={fullName} src={user.image} size="sm" />
        <span className="hidden text-left sm:block">
          <span className="block text-xs font-medium leading-tight text-fg">{fullName}</span>
          <span className="block text-[11px] leading-tight text-fg-subtle">@{user.username}</span>
        </span>
        <Icon name="chevronDown" className="hidden text-sm text-fg-subtle sm:block" />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account"
          className="absolute right-0 top-12 z-40 w-72 rounded-card border border-border bg-surface p-3 shadow-popover animate-scale-in"
        >
          <div className="flex items-center gap-3 border-b border-border pb-3">
            <Avatar name={fullName} src={user.image} size="md" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-fg">{fullName}</p>
              <p className="truncate text-xs text-fg-subtle">{user.email}</p>
            </div>
          </div>

          <dl className="flex flex-col gap-2 border-b border-border py-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-subtle">Access token</dt>
              <dd>
                <Badge tone="success" icon="lock">
                  In memory
                </Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-subtle">Refresh token</dt>
              <dd className="text-fg">{formatRemaining(tokenService.getRefreshTokenTtl())}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-fg-subtle">Remember me</dt>
              <dd className="text-fg">{tokenService.isRememberMeEnabled() ? 'On' : 'Off'}</dd>
            </div>
          </dl>

          <div className="flex flex-col gap-1 pt-2">
            {/* Makes the silent-refresh path demonstrable: the next authenticated
                request 401s, refreshes and replays without the user noticing. */}
            <Button
              variant="ghost"
              size="sm"
              leftIcon="refresh"
              className="justify-start"
              onClick={() => {
                tokenService.expireAccessToken();
                close();
                info(
                  'Access token discarded',
                  'The next API call will 401, silently refresh and retry.',
                );
              }}
            >
              Simulate token expiry
            </Button>

            <Button
              variant="ghost"
              size="sm"
              leftIcon="logout"
              className="justify-start text-danger hover:bg-danger/10 hover:text-danger"
              onClick={() => {
                close();
                logout();
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
