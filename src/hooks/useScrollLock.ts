import { useEffect } from 'react';

let lockCount = 0;
let restoreOverflow = '';

/**
 * Locks background scrolling while an overlay is open. Reference-counted so a
 * drawer opening a confirmation dialog on top of it does not release the lock
 * when only the inner overlay closes.
 */
export function useScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;

    if (lockCount === 0) {
      restoreOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    lockCount += 1;

    return () => {
      lockCount -= 1;
      if (lockCount === 0) document.body.style.overflow = restoreOverflow;
    };
  }, [active]);
}
