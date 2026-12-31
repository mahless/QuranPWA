import React from 'react';
import { RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useUpdateStore } from '../store/useUpdateStore';

export const UpdateBanner: React.FC = () => {
  const status = useUpdateStore((state) => state.status);
  const availableVersion = useUpdateStore((state) => state.availableVersion);
  const dismissed = useUpdateStore((state) => state.dismissed);
  const dismissUpdate = useUpdateStore((state) => state.dismissUpdate);
  const triggerApplyUpdate = useUpdateStore((state) => state.triggerApplyUpdate);

  const isInProgress = status === 'downloading' || status === 'updating';
  const isVisible = isInProgress || (status === 'available' && !dismissed);

  const message =
    status === 'downloading'
      ? availableVersion
        ? `جارٍ تحميل التحديث (${availableVersion})...`
        : 'جارٍ تحميل التحديث...'
      : status === 'updating'
        ? 'جارٍ تطبيق التحديث دون فقدان بياناتك...'
        : availableVersion
          ? `يتوفر تحديث جديد (${availableVersion})`
          : 'يتوفر تحديث جديد للتطبيق';

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          role="status"
          aria-live="polite"
          data-testid="app-update-banner"
          initial={{ opacity: 0, y: 12, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className="pointer-events-auto w-full max-w-md"
        >
          <div className="flex items-center justify-between gap-2.5 rounded-2xl bg-primary dark:bg-emerald-600 text-white px-3 py-2.5 text-xs font-bold shadow-xl border border-white/20">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <RefreshCw
                size={15}
                className={`shrink-0 ${isInProgress ? 'animate-spin' : ''}`}
              />
              <span className="leading-snug truncate">{message}</span>
            </div>

            {status === 'available' && (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={triggerApplyUpdate}
                  data-testid="apply-update-btn"
                  className="px-3 py-1.5 rounded-xl bg-white text-primary dark:text-emerald-700 text-xs font-black active:scale-95 transition-transform shadow-sm"
                >
                  حدّث الآن
                </button>
                <button
                  type="button"
                  onClick={dismissUpdate}
                  aria-label="إغلاق تنبيه التحديث"
                  className="w-6 h-6 rounded-full bg-white/20 hover:bg-white/30 active:scale-90 flex items-center justify-center transition-all"
                >
                  <X size={13} strokeWidth={2.5} />
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
