import { useEffect, useRef } from 'react';
import {
  isWakeLockSupported,
  NavigatorWithWakeLock,
  WakeLockSentinelLike,
} from '../utils/wakeLockUtils';

/**
 * Keeps the device screen awake via the Screen Wake Lock API whenever `active` is true.
 * Automatically releases on deactivate/unmount/tab hide, and re-acquires when returning
 * to the app or after a user gesture (for browsers that require interaction).
 */
export function useWakeLock(active: boolean): void {
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const requestInFlightRef = useRef(false);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const nav = window.navigator as NavigatorWithWakeLock;
    if (!isWakeLockSupported(nav) || !nav.wakeLock) return;

    let disposed = false;

    const releaseCurrent = () => {
      const current = sentinelRef.current;
      sentinelRef.current = null;
      if (current && !current.released) {
        current.release().catch(() => {
          // Ignore release errors when browser already dropped the lock
        });
      }
    };

    const requestLock = async () => {
      if (disposed || !activeRef.current) return;
      if (document.visibilityState !== 'visible') return;
      if (sentinelRef.current && !sentinelRef.current.released) return;
      if (requestInFlightRef.current) return;

      requestInFlightRef.current = true;
      try {
        const sentinel = await nav.wakeLock!.request('screen');
        if (disposed || !activeRef.current || document.visibilityState !== 'visible') {
          sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        sentinel.addEventListener?.(
          'release',
          () => {
            if (sentinelRef.current === sentinel) {
              sentinelRef.current = null;
            }
          },
          { once: true }
        );
      } catch {
        // Silently ignore denials (e.g., low battery mode, missing user gesture, browser policy)
      } finally {
        requestInFlightRef.current = false;
      }
    };

    if (!active) {
      releaseCurrent();
      return;
    }

    void requestLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      } else {
        releaseCurrent();
      }
    };

    const handleFocusOrGesture = () => {
      if (!sentinelRef.current || sentinelRef.current.released) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocusOrGesture);
    window.addEventListener('pointerdown', handleFocusOrGesture, { passive: true });
    window.addEventListener('keydown', handleFocusOrGesture, { passive: true });

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocusOrGesture);
      window.removeEventListener('pointerdown', handleFocusOrGesture);
      window.removeEventListener('keydown', handleFocusOrGesture);
      releaseCurrent();
    };
  }, [active]);
}
