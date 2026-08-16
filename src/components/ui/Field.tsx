import { cn } from '@/lib/cn';

export interface FieldProps {
  id: string;
  label: string;
  /** Hides the label visually while keeping it available to screen readers. */
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Shared label / hint / error scaffolding. Centralising it means every form
 * control in the app is labelled and wires up `aria-describedby` the same way,
 * instead of each call site remembering to.
 */
export function Field({
  id,
  label,
  hideLabel = false,
  hint,
  error,
  required = false,
  className,
  children,
}: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label
        htmlFor={id}
        className={cn(
          'text-sm font-medium text-fg',
          hideLabel && 'sr-only',
        )}
      >
        {label}
        {required ? (
          <span className="ml-0.5 text-danger" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      {children}

      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs text-fg-subtle">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
