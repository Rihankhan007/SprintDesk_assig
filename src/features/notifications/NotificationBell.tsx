import { useCallback, useRef, useState } from 'react';
import { Badge, Button, EmptyState, Icon, type IconName } from '@/components/ui';
import { useOutsideClick } from '@/hooks/useOutsideClick';
import { cn } from '@/lib/cn';
import { formatRelativeTime } from '@/lib/format';
import { selectUnreadCount, useNotificationStore, type NotificationKind } from './store';
import { useNotificationPolling } from './useNotificationPolling';

const kindIcons: Record<NotificationKind, IconName> = {
  mention: 'comment',
  assignment: 'user',
  review: 'eye',
  system: 'sparkles',
};

export interface NotificationBellProps {
  /** Polling only runs for a signed-in user. */
  enabled: boolean;
}

export function NotificationBell({ enabled }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const items = useNotificationStore((state) => state.items);
  const unreadCount = useNotificationStore(selectUnreadCount);
  const markRead = useNotificationStore((state) => state.markRead);
  const markAllRead = useNotificationStore((state) => state.markAllRead);
  const clearAll = useNotificationStore((state) => state.clearAll);

  const { isPolling, isFetching } = useNotificationPolling({ enabled, isPanelOpen: open });

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useOutsideClick(containerRef, open, close);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Notifications: ${unreadCount} unread`
            : 'Notifications: none unread'
        }
        className="relative flex h-10 w-10 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-raised hover:text-fg"
      >
        <Icon name="bell" className="text-lg" />

        {unreadCount > 0 ? (
          <span
            // The count is already in the button's accessible name.
            aria-hidden="true"
            className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-2 top-16 z-40 rounded-card border border-border bg-surface shadow-popover animate-scale-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96"
        >
          <header className="flex items-center gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-fg">Notifications</h2>

            {unreadCount > 0 ? <Badge tone="danger">{unreadCount} new</Badge> : null}

            <span
              className="ml-auto flex items-center gap-1 text-[11px] text-fg-subtle"
              title={
                isPolling
                  ? 'Polling every 15 seconds while this tab is visible'
                  : 'Polling paused while this tab is hidden'
              }
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  isPolling ? 'bg-success' : 'bg-fg-subtle',
                  isFetching && 'animate-pulse',
                )}
                aria-hidden="true"
              />
              {isPolling ? 'Live' : 'Paused'}
            </span>
          </header>

          {items.length > 0 ? (
            <>
              <ul className="scroll-thin max-h-[60vh] overflow-y-auto sm:max-h-80">
                {items.map((item) => (
                  <li key={item.id} className="border-b border-border last:border-0">
                    <button
                      type="button"
                      onClick={() => markRead(item.id)}
                      disabled={item.read}
                      className={cn(
                        'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors',
                        item.read ? 'opacity-60' : 'hover:bg-canvas',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                          item.read ? 'bg-canvas text-fg-subtle' : 'bg-brand-50 text-brand-600',
                        )}
                      >
                        <Icon name={kindIcons[item.kind]} className="text-sm" />
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="text-sm font-medium text-fg">{item.title}</span>
                          {!item.read ? (
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-brand-600"
                              aria-label="Unread"
                            />
                          ) : null}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">
                          {item.body}
                        </span>
                        <span className="mt-1 block text-[11px] text-fg-subtle">
                          {formatRelativeTime(item.createdAt)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>

              <footer className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon="mailCheck"
                  onClick={markAllRead}
                  disabled={unreadCount === 0}
                >
                  Mark all as read
                </Button>
                <Button variant="ghost" size="sm" onClick={clearAll}>
                  Clear
                </Button>
              </footer>
            </>
          ) : (
            <EmptyState
              icon="bell"
              title="No notifications yet"
              description={
                enabled
                  ? 'New activity from the team feed will appear here within a few seconds.'
                  : 'Sign in to start receiving updates.'
              }
            />
          )}
        </div>
      ) : null}
    </div>
  );
}
