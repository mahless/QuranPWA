import React, { useEffect } from 'react';
import { WifiOff, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useStore } from '../store/useStore';
import { resolveOfflineDisplayState } from '../utils/pwaUtils';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const offlineBannerDismissed = useStore((state) => state.offlineBannerDismissed);
  const dismissOfflineBanner = useStore((state) => state.dismissOfflineBanner);
  const showOfflineBanner = useStore((state) => state.showOfflineBanner);

  useEffect(() => {
    if (isOnline) {
      showOfflineBanner();
    }
  }, [isOnline, showOfflineBanner]);

  const displayState = resolveOfflineDisplayState({
    isOnline,
    isBannerDismissed: offlineBannerDismissed,
  });

  return (
    <AnimatePresence>
      {displayState === 'banner' && (
        <motion.div
          role="status"
          aria-live="polite"
          data-testid="offline-banner"
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-[55] w-max max-w-[calc(100vw-1.5rem)]"
        >
          <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-amber-600 dark:bg-amber-600/95 text-white pr-3.5 pl-2 py-2 text-xs font-bold shadow-xl border border-amber-400/30">
            <div className="flex items-center gap-2 min-w-0">
              <WifiOff size={15} className="shrink-0" />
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
  );
};
