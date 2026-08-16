import { useEffect, useState } from 'react';

/**
 * Tracks whether the tab is in the foreground. Used to suspend polling on a
 * hidden tab, which stops a background tab from burning request quota and
 * battery.
 */
export function usePageVisibility(): boolean {
  const [isVisible, setIsVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );

  useEffect(() => {
    const onVisibilityChange = () => setIsVisible(document.visibilityState !== 'hidden');

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return isVisible;
}
