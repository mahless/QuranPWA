import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  shouldShowExitPromptOnPopState,
  syncHistoryGuardOnLocationChange,
} from '../utils/backNavigationGuard';
import {
  getExitToastBottomClassForDock,
  resolveBottomDockMode,
} from '../utils/floatingLayoutUtils';
import { resolveOfflineDisplayState, shouldShowFloatingInstallBanner } from '../utils/pwaUtils';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useStore } from '../store/useStore';
import { useAudioStore } from '../store/useAudioStore';
import { useReadingDockStore } from '../store/useReadingDockStore';
import { useUpdateStore } from '../store/useUpdateStore';

const EXIT_PROMPT_DURATION_MS = 2500;

export default function HistoryGuard() {
  const location = useLocation();
  const isOnline = useOnlineStatus();
  const { isInstalled, isInstallable, isIOS } = usePWAInstall();
  const modalCount = useStore((state) => state.modalCount);
  const offlineBannerDismissed = useStore((state) => state.offlineBannerDismissed);
  const floatingInstallDismissed = useStore((state) => state.floatingInstallDismissed);
  const hasControls = useReadingDockStore((state) => state.controls !== null);
  const isAudioOpen = useAudioStore((state) => state.isOpen);
  const isAudioCollapsed = useAudioStore((state) => state.isPlayerCollapsed);
  const updateStatus = useUpdateStore((state) => state.status);
  const updateDismissed = useUpdateStore((state) => state.dismissed);
  const [showExitPrompt, setShowExitPrompt] = useState(false);
  const timerRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    syncHistoryGuardOnLocationChange(location.pathname);
  }, [location.pathname, location.search, location.hash, location.key]);

  useEffect(() => {
    if (location.pathname !== '/' || modalCount > 0) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setShowExitPrompt(false);
    }
  }, [location.pathname, modalCount]);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const hasOpenModal = useStore.getState().modalCount > 0;
      const shouldShow = shouldShowExitPromptOnPopState({
        pathname: window.location.pathname || '/',
        state: event.state,
        hasOpenModal,
      });

      if (!shouldShow) {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        setShowExitPrompt(false);
        return;
      }

      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setShowExitPrompt(true);
      timerRef.current = window.setTimeout(() => {
        setShowExitPrompt(false);
        timerRef.current = null;
      }, EXIT_PROMPT_DURATION_MS);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const isOfflineBannerVisible =
    resolveOfflineDisplayState({
      isOnline,
      isBannerDismissed: offlineBannerDismissed,
    }) === 'banner';

  const isFloatingInstallVisible = shouldShowFloatingInstallBanner({
    isInstalled,
    isInstallable,
    isIOS,
    isDismissed: floatingInstallDismissed,
    hasOpenModal: modalCount > 0,
  });

  const dockMode = resolveBottomDockMode({
    hasControls,
    isAudioOpen,
    isAudioCollapsed,
  });

  const isUpdateBannerVisible =
    updateStatus === 'updating' || (updateStatus === 'available' && !updateDismissed);

  const bottomClass = getExitToastBottomClassForDock({
    dockMode,
    isOfflineBannerVisible,
    isFloatingInstallVisible,
    isUpdateBannerVisible,
  });

  return (
    <AnimatePresence>
      {showExitPrompt && (
        <motion.div
          role="status"
          aria-live="polite"
          data-testid="exit-back-toast"
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.96 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          className={`fixed ${bottomClass} left-1/2 -translate-x-1/2 z-[56] pointer-events-none max-w-[calc(100vw-2rem)] px-4 py-2 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold text-center shadow-xl border border-slate-700/50 dark:border-white/15 transition-[bottom] duration-200`}
        >
          اضغط مرة أخرى لإغلاق التطبيق
        </motion.div>
      )}
    </AnimatePresence>
  );
}
