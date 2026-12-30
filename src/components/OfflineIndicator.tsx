import React, { useEffect, useRef, useState } from 'react';
import { Wifi, WifiOff, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useStore } from '../store/useStore';
import { resolveOfflineDisplayState } from '../utils/pwaUtils';
import { shouldTriggerReconnectToast } from '../utils/floatingLayoutUtils';

const RECONNECT_TOAST_DURATION_MS = 3500;

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const offlineBannerDismissed = useStore((state) => state.offlineBannerDismissed);
  const dismissOfflineBanner = useStore((state) => state.dismissOfflineBanner);
  const showOfflineBanner = useStore((state) => state.showOfflineBanner);
  const wasOnlineRef = useRef<boolean>(isOnline);
  const reconnectTimerRef = useRef<number | null>(null);
  const [showReconnected, setShowReconnected] = useState(false);

  useEffect(() => {
    const wasOnline = wasOnlineRef.current;
    wasOnlineRef.current = isOnline;

    if (isOnline) {
      showOfflineBanner();
      if (shouldTriggerReconnectToast({ wasOnline, isOnline })) {
        setShowReconnected(true);
        if (reconnectTimerRef.current !== null) {
          window.clearTimeout(reconnectTimerRef.current);
        }
        reconnectTimerRef.current = window.setTimeout(() => {
          setShowReconnected(false);
          reconnectTimerRef.current = null;
        }, RECONNECT_TOAST_DURATION_MS);
      }
    } else {
      setShowReconnected(false);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    }
  }, [isOnline, showOfflineBanner]);

  useEffect(() => {
    return () => {
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
    };
  }, []);

  const displayState = resolveOfflineDisplayState({
    isOnline,
    isBannerDismissed: offlineBannerDismissed,
  });

  return (
    <>
      <AnimatePresence>
        {displayState === 'banner' && (
          <motion.div
            key="offline-banner"
            role="status"
            aria-live="polite"
            data-testid="offline-banner"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="pointer-events-auto w-max max-w-full"
          >
            <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-amber-600 dark:bg-amber-600/95 text-white pr-3.5 pl-2 py-2 text-xs font-bold shadow-xl border border-amber-400/30">
              <div className="flex items-center gap-2 min-w-0">
                <WifiOff size={14} className="shrink-0" />
                <span className="leading-snug">وضع عدم الاتصال — البيانات المحفوظة متاحة</span>
              </div>
              <button
                type="button"
                onClick={dismissOfflineBanner}
                aria-label="إغلاق رسالة وضع عدم الاتصال"
                data-testid="dismiss-offline-banner"
                className="w-6 h-6 rounded-full bg-white/20 hover:bg-white/30 active:scale-90 flex items-center justify-center transition-all shrink-0"
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showReconnected && isOnline && (
          <motion.div
            key="online-restored-banner"
            role="status"
            aria-live="polite"
            data-testid="online-restored-banner"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="pointer-events-auto w-max max-w-full"
          >
            <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-emerald-600 dark:bg-emerald-600/95 text-white pr-3.5 pl-2 py-2 text-xs font-bold shadow-xl border border-emerald-400/30">
              <div className="flex items-center gap-2 min-w-0">
                <Wifi size={14} className="shrink-0" />
                <span className="leading-snug">تمت استعادة الاتصال بالإنترنت</span>
              </div>
              <button
                type="button"
                onClick={() => setShowReconnected(false)}
                aria-label="إغلاق تنبيه عودة الاتصال"
                className="w-6 h-6 rounded-full bg-white/20 hover:bg-white/30 active:scale-90 flex items-center justify-center transition-all shrink-0"
              >
                <X size={13} strokeWidth={2.5} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

