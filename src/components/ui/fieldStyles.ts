/** Builds the `aria-describedby` value for a control rendered inside a `Field`. */
export function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [error ? `${id}-error` : null, hint && !error ? `${id}-hint` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

/** Shared surface/border/focus treatment for inputs, textareas and the select trigger. */
export const controlClasses =
  'w-full rounded-lg border bg-surface px-3 text-sm text-fg placeholder:text-fg-subtle ' +
  'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ' +
  'focus-visible:ring-offset-1 focus-visible:ring-offset-canvas disabled:cursor-not-allowed ' +
  'disabled:bg-canvas disabled:text-fg-subtle';
