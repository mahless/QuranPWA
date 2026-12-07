import { useEffect, useRef } from 'react';
import {
  nextModalToken,
  pushModalHistoryState,
  shouldCloseModalOnPopState,
} from '../utils/backNavigationGuard';

interface PendingRollback {
  timerId: number;
  token: string;
}

const pendingRollbacks = new Map<string, PendingRollback>();

/**
 * Hook to handle closing modals with the browser/hardware back button.
 * Supports nested modals cleanly and ensures Home exit guard remains intact.
 */
export function useModalBackHandler(isOpen: boolean, onClose: () => void, modalId: string) {
  const onCloseRef = useRef(onClose);
  const activeTokenRef = useRef<string | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const pending = pendingRollbacks.get(modalId);
    if (pending) {
      window.clearTimeout(pending.timerId);
      pendingRollbacks.delete(modalId);
    }

    const currentState = window.history.state as {
      modalOpen?: boolean;
      modalId?: string;
      modalToken?: string;
    } | null;

    let token: string;
    if (
      currentState?.modalOpen &&
      currentState?.modalId === modalId &&
      typeof currentState?.modalToken === 'string' &&
      pending?.token === currentState.modalToken
    ) {
      // Reuse existing history entry across React StrictMode remounts
      token = currentState.modalToken;
    } else {
      token = nextModalToken(modalId);
      pushModalHistoryState(modalId, token);
    }

    activeTokenRef.current = token;

    const handlePopState = (event: PopStateEvent) => {
      const myToken = activeTokenRef.current;
      if (!myToken) return;
      if (shouldCloseModalOnPopState(event.state, myToken)) {
        activeTokenRef.current = null;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      const myToken = activeTokenRef.current;
      activeTokenRef.current = null;
      if (!myToken) return;

      const timerId = window.setTimeout(() => {
        pendingRollbacks.delete(modalId);
        const topState = window.history.state as {
          modalOpen?: boolean;
          modalToken?: string;
        } | null;
        if (topState?.modalOpen && topState?.modalToken === myToken) {
          window.history.back();
        }
      }, 0);

      pendingRollbacks.set(modalId, { timerId, token: myToken });
    };
  }, [isOpen, modalId]);
}
