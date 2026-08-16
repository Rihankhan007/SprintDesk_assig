import { forwardRef, memo } from 'react';
import { cn } from '@/lib/cn';
import { buttonStyles, iconButtonSizes, type ButtonSize, type ButtonVariant } from './buttonStyles';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and blocks interaction without changing layout width. */
  isLoading?: boolean;
  loadingText?: string;
  leftIcon?: IconName;
  rightIcon?: IconName;
  fullWidth?: boolean;
}

export const Button = memo(
  forwardRef<HTMLButtonElement, ButtonProps>(function Button(
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      loadingText,
      leftIcon,
      rightIcon,
      fullWidth = false,
      className,
      children,
      disabled,
      type = 'button',
      ...rest
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        // `aria-busy` keeps the accessible name stable while loading; the label
        // is not swapped out so screen readers do not re-announce the button.
        aria-busy={isLoading || undefined}
        disabled={disabled || isLoading}
        className={buttonStyles({ variant, size, fullWidth, className })}
        {...rest}
      >
        {isLoading ? (
          <Spinner label={loadingText ?? 'Loading'} />
        ) : leftIcon ? (
          <Icon name={leftIcon} className="text-[1.15em]" />
        ) : null}
        {children}
        {rightIcon && !isLoading ? <Icon name={rightIcon} className="text-[1.15em]" /> : null}
      </button>
    );
  }),
);

export interface IconButtonProps extends Omit<ButtonProps, 'leftIcon' | 'rightIcon' | 'children'> {
  icon: IconName;
  /** Required: an icon-only control has no visible text to name it. */
  label: string;
}

export const IconButton = memo(
  forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
    { icon, label, variant = 'ghost', size = 'md', className, ...rest },
    ref,
  ) {
    return (
      <Button
        ref={ref}
        variant={variant}
        size={size}
        aria-label={label}
        title={label}
        className={cn('px-0', iconButtonSizes[size], className)}
        {...rest}
      >
        <Icon name={icon} />
      </Button>
    );
  }),
);
