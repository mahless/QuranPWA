import React from 'react';
import { WifiOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useStore } from '../store/useStore';
import { resolveOfflineDisplayState } from '../utils/pwaUtils';

interface OfflineHeaderButtonProps {
  className?: string;
}

export const OfflineHeaderButton: React.FC<OfflineHeaderButtonProps> = ({ className = '' }) => {
  const isOnline = useOnlineStatus();
  const offlineBannerDismissed = useStore((state) => state.offlineBannerDismissed);
  const showOfflineBanner = useStore((state) => state.showOfflineBanner);

  const displayState = resolveOfflineDisplayState({
    isOnline,
    isBannerDismissed: offlineBannerDismissed,
  });

  if (displayState !== 'header_icon') {
    return null;
  }

  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.16 }}
      onClick={showOfflineBanner}
      aria-label="وضع عدم الاتصال — اضغط لعرض الرسالة"
      title="وضع عدم الاتصال"
      data-testid="header-offline-btn"
      className={`w-9 h-9 rounded-xl bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center active:scale-90 transition-all shrink-0 ${className}`}
    >
      <WifiOff size={17} />
    </motion.button>
  );
};
