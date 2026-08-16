import { useMemo } from 'react';
import { create } from 'zustand';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  /** Milliseconds until auto-dismiss; `0` keeps the toast until dismissed. */
  duration: number;
  action?: ToastAction;
}

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
  action?: ToastAction;
  /**
   * Collapses repeats: pushing the same key replaces the existing toast instead
   * of stacking. Used by the notification poller, which can fire repeatedly.
   */
  dedupeKey?: string;
}

interface ToastState {
  toasts: Toast[];
  push: (input: ToastInput) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

/** Beyond this the stack covers the viewport on mobile; oldest is evicted. */
const MAX_VISIBLE = 3;
const DEFAULT_DURATION = 5000;

const timers = new Map<string, ReturnType<typeof setTimeout>>();

function clearTimer(id: string): void {
  const timer = timers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

let counter = 0;

/**
 * Toasts live in a store rather than a context so non-React code (the HTTP
 * layer, the notification poller) can raise one without a hook.
 */
export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],

  push: (input) => {
    const id = input.dedupeKey ?? `toast-${(counter += 1)}`;
    const duration = input.duration ?? DEFAULT_DURATION;

    const toast: Toast = {
      id,
      title: input.title,
      description: input.description,
      variant: input.variant ?? 'info',
      duration,
      action: input.action,
    };

    clearTimer(id);

    set((state) => {
      const withoutDuplicate = state.toasts.filter((existing) => existing.id !== id);
      const next = [...withoutDuplicate, toast];
      const overflow = next.slice(0, Math.max(0, next.length - MAX_VISIBLE));

      for (const evicted of overflow) clearTimer(evicted.id);

      return { toasts: next.slice(-MAX_VISIBLE) };
    });

    if (duration > 0) {
      timers.set(
        id,
        setTimeout(() => get().dismiss(id), duration),
      );
    }

    return id;
  },

  dismiss: (id) => {
    clearTimer(id);
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },

  dismissAll: () => {
    for (const toast of get().toasts) clearTimer(toast.id);
    set({ toasts: [] });
  },
}));

export interface UseToastResult {
  toasts: Toast[];
  toast: (input: ToastInput) => string;
  success: (title: string, description?: string) => string;
  error: (title: string, description?: string) => string;
  warning: (title: string, description?: string) => string;
  info: (title: string, description?: string) => string;
  dismiss: (id: string) => void;
  dismissAll: () => void;
}

function withVariant(variant: ToastVariant) {
  return (title: string, description?: string): string =>
    useToastStore.getState().push({ title, description, variant });
}

/**
 * Stable action identities.
 *
 * Every helper reads the store through `getState()` rather than closing over it,
 * so these functions are created once for the lifetime of the module. That means
 * passing `success` into a `useCallback`/`useEffect` dependency array never
 * causes a re-run, which matters because toasts are raised from effects.
 */
const actions = {
  toast: (input: ToastInput) => useToastStore.getState().push(input),
  success: withVariant('success'),
  error: withVariant('error'),
  warning: withVariant('warning'),
  info: withVariant('info'),
  dismiss: (id: string) => useToastStore.getState().dismiss(id),
  dismissAll: () => useToastStore.getState().dismissAll(),
} as const;

/** Component-facing API: the live toast list plus the stable action helpers. */
export function useToast(): UseToastResult {
  const toasts = useToastStore((state) => state.toasts);

  return useMemo(() => ({ toasts, ...actions }), [toasts]);
}

/** Imperative escape hatch for use outside React (interceptors, pollers). */
export const toast = actions;
