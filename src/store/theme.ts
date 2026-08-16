import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeState {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** Cycles light → dark → system, used by the single toolbar button. */
  cycle: () => void;
}

const order: ThemeMode[] = ['light', 'dark', 'system'];

function prefersDark(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  return mode === 'system' ? (prefersDark() ? 'dark' : 'light') : mode;
}

/**
 * Persisted under the key the inline script in `index.html` reads, so the
 * correct theme class is on <html> before React mounts (no flash of light).
 */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      mode: 'system',
      setMode: (mode) => set({ mode }),
      cycle: () => {
        const next = order[(order.indexOf(get().mode) + 1) % order.length]!;
        set({ mode: next });
      },
    }),
    { name: 'sprintdesk.theme', version: 1 },
  ),
);

/**
 * The concrete theme in effect, following the OS while the mode is "system".
 * Charts need this because SVG cannot read Tailwind's CSS custom properties for
 * series colours.
 */
export function useResolvedTheme(): 'light' | 'dark' {
  const mode = useThemeStore((state) => state.mode);
  const [resolved, setResolved] = useState(() => resolveTheme(mode));

  useEffect(() => {
    setResolved(resolveTheme(mode));
    if (mode !== 'system') return;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setResolved(media.matches ? 'dark' : 'light');
    media.addEventListener('change', onChange);

    return () => media.removeEventListener('change', onChange);
  }, [mode]);

  return resolved;
}

/**
 * Applies the resolved theme to the document and keeps it in sync with the OS
 * preference while the user is on "system". Called once from the app root.
 */
export function initialiseTheme(): () => void {
  const apply = () => {
    const resolved = resolveTheme(useThemeStore.getState().mode);
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.classList.toggle('light', resolved === 'light');
    root.style.colorScheme = resolved;
  };

  apply();

  const unsubscribe = useThemeStore.subscribe(apply);
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  media.addEventListener('change', apply);

  return () => {
    unsubscribe();
    media.removeEventListener('change', apply);
  };
}
