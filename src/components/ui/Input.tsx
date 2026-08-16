import { forwardRef, useId, useState } from 'react';
import { cn } from '@/lib/cn';
import { Field } from './Field';
import { controlClasses, describedBy } from './fieldStyles';
import { Icon, type IconName } from './Icon';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  leadingIcon?: IconName;
  /** Renders a show/hide toggle; only meaningful with `type="password"`. */
  revealable?: boolean;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hideLabel,
    hint,
    error,
    leadingIcon,
    revealable = false,
    required,
    className,
    containerClassName,
    id: providedId,
    type = 'text',
    ...rest
  },
  ref,
) {
  const generatedId = useId();
  const id = providedId ?? generatedId;
  const [revealed, setRevealed] = useState(false);

  const resolvedType = revealable && revealed ? 'text' : type;

  return (
    <Field
      id={id}
      label={label}
      hideLabel={hideLabel}
      hint={hint}
      error={error}
      required={required}
      className={containerClassName}
    >
      <div className="relative">
        {leadingIcon ? (
          <Icon
            name={leadingIcon}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-fg-subtle"
          />
        ) : null}

        <input
          ref={ref}
          id={id}
          type={resolvedType}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          className={cn(
            controlClasses,
            'h-10',
            leadingIcon && 'pl-10',
            revealable && 'pr-10',
            error ? 'border-danger' : 'border-border-strong',
            className,
          )}
          {...rest}
        />

        {revealable ? (
          <button
            type="button"
            onClick={() => setRevealed((value) => !value)}
            className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-fg-subtle transition-colors hover:text-fg"
            aria-label={revealed ? 'Hide password' : 'Show password'}
            aria-pressed={revealed}
          >
            <Icon name={revealed ? 'eyeOff' : 'eye'} className="text-base" />
          </button>
        ) : null}
      </div>
    </Field>
  );
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hideLabel?: boolean;
  hint?: string;
  error?: string;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hideLabel, hint, error, required, className, containerClassName, id: providedId, ...rest },
  ref,
) {
  const generatedId = useId();
  const id = providedId ?? generatedId;

  return (
    <Field
      id={id}
      label={label}
      hideLabel={hideLabel}
      hint={hint}
      error={error}
      required={required}
      className={containerClassName}
    >
      <textarea
        ref={ref}
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={cn(
          controlClasses,
          'min-h-[80px] resize-y py-2 leading-relaxed',
          error ? 'border-danger' : 'border-border-strong',
          className,
        )}
        {...rest}
      />
    </Field>
  );
});
