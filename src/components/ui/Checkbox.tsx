import { forwardRef, useId } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  hint?: string;
}

/**
 * The native input stays in the DOM (visually hidden but not `display: none`)
 * so it keeps native focus, keyboard toggling and form semantics; the visible
 * box is decorative and driven by `peer-*` state.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, hint, className, id: providedId, ...rest },
  ref,
) {
  const generatedId = useId();
  const id = providedId ?? generatedId;

  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      <span className="relative flex h-5 items-center">
        <input
          ref={ref}
          id={id}
          type="checkbox"
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="peer h-4 w-4 cursor-pointer appearance-none rounded border border-border-strong bg-surface transition-colors checked:border-brand-600 checked:bg-brand-600 focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-50"
          {...rest}
        />
        <Icon
          name="check"
          className="pointer-events-none absolute left-0.5 top-1 hidden text-[12px] text-white peer-checked:block"
        />
      </span>

      <span className="flex flex-col">
        <label htmlFor={id} className="cursor-pointer text-sm text-fg">
          {label}
        </label>
        {hint ? (
          <span id={`${id}-hint`} className="text-xs text-fg-subtle">
            {hint}
          </span>
        ) : null}
      </span>
    </div>
  );
});
