import { memo } from 'react';
import { createPortal } from 'react-dom';
import { useToast, type Toast as ToastData, type ToastVariant } from '@/hooks/useToast';
import { cn } from '@/lib/cn';
import { IconButton } from './Button';
import { Icon, type IconName } from './Icon';

const variantStyles: Record<ToastVariant, { accent: string; icon: IconName; iconColor: string }> = {
  info: { accent: 'border-l-info', icon: 'info', iconColor: 'text-info' },
  success: { accent: 'border-l-success', icon: 'circleCheck', iconColor: 'text-success' },
  warning: { accent: 'border-l-warning', icon: 'alert', iconColor: 'text-warning' },
  error: { accent: 'border-l-danger', icon: 'alert', iconColor: 'text-danger' },
};

const ToastCard = memo(function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastData;
  onDismiss: (id: string) => void;
}) {
  const styles = variantStyles[toast.variant];

  return (
    <li
      className={cn(
        'pointer-events-auto flex w-full items-start gap-3 rounded-lg border border-l-4 border-border',
        'bg-surface-raised p-3 shadow-popover animate-slide-in-up',
        styles.accent,
      )}
    >
      <Icon name={styles.icon} className={cn('mt-0.5 text-base', styles.iconColor)} />

      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-fg">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-xs leading-relaxed text-fg-muted">{toast.description}</p>
        ) : null}

        {toast.action ? (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismiss(toast.id);
            }}
            className="mt-2 rounded text-xs font-semibold text-brand-600 hover:underline"
          >
            {toast.action.label}
          </button>
        ) : null}
      </div>

      <IconButton
        icon="close"
        label="Dismiss notification"
        size="sm"
        className="-mr-1 -mt-1 h-7 w-7 text-xs"
        onClick={() => onDismiss(toast.id)}
      />
    </li>
  );
});

/**
 * Single viewport mounted once at the app root.
 *
 * `role="status"` + `aria-live="polite"` means toasts are announced without
 * stealing focus, and the container stays mounted so assistive tech observes
 * mutations rather than a new live region appearing.
 */
export function ToastViewport() {
  const { toasts, dismiss } = useToast();

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-relevant="additions text"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center p-4 sm:inset-x-auto sm:bottom-4 sm:right-4 sm:justify-end sm:p-0"
    >
      <ul className="flex w-full max-w-sm flex-col gap-2">
        {toasts.map((item) => (
          <ToastCard key={item.id} toast={item} onDismiss={dismiss} />
        ))}
      </ul>
    </div>,
    document.body,
  );
}
