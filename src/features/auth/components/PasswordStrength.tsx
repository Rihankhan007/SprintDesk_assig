import { memo, useMemo } from 'react';
import { cn } from '@/lib/cn';

export interface PasswordStrengthProps {
  password: string;
  id?: string;
}

interface Strength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  textClass: string;
  hint: string;
}

/**
 * Heuristic strength meter: length is weighted most heavily, then character
 * variety. Deliberately simple and dependency-free — it is guidance for the
 * user, not a security control.
 */
function evaluate(password: string): Strength {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^\w\s]/.test(password)) score += 1;

  const levels: Strength[] = [
    {
      score: 0,
      label: 'Too short',
      barClass: 'bg-danger',
      textClass: 'text-danger',
      hint: 'Use at least 8 characters.',
    },
    {
      score: 1,
      label: 'Weak',
      barClass: 'bg-danger',
      textClass: 'text-danger',
      hint: 'Add length — 12 characters or more is much stronger.',
    },
    {
      score: 2,
      label: 'Fair',
      barClass: 'bg-warning',
      textClass: 'text-warning',
      hint: 'Mix upper and lower case letters.',
    },
    {
      score: 3,
      label: 'Good',
      barClass: 'bg-info',
      textClass: 'text-info',
      hint: 'Add a number and a symbol for a strong password.',
    },
    {
      score: 4,
      label: 'Strong',
      barClass: 'bg-success',
      textClass: 'text-success',
      hint: 'Great — this password is strong.',
    },
  ];

  return levels[Math.min(score, 4)]!;
}

export const PasswordStrength = memo(function PasswordStrength({ password, id }: PasswordStrengthProps) {
  const strength = useMemo(() => evaluate(password), [password]);

  if (password.length === 0) return null;

  return (
    <div className="flex flex-col gap-1.5" id={id}>
      <div className="flex items-center gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((segment) => (
          <span
            key={segment}
            className={cn(
              'h-1 flex-1 rounded-full transition-colors',
              segment < Math.max(strength.score, 1) ? strength.barClass : 'bg-border',
            )}
          />
        ))}
      </div>

      {/* One polite live region carries both the rating and the next step, so
          the meter is useful without seeing the bars. */}
      <p className="text-xs" role="status">
        <span className={cn('font-medium', strength.textClass)}>
          Password strength: {strength.label}.
        </span>{' '}
        <span className="text-fg-subtle">{strength.hint}</span>
      </p>
    </div>
  );
});
