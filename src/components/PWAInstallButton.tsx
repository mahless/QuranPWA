import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useStore } from '../store/useStore';
import { resolveOfflineDisplayState, shouldShowFloatingInstallBanner } from '../utils/pwaUtils';

interface PWAInstallButtonProps {
  variant?: 'floating' | 'card';
}

const FLOATING_DISMISS_KEY = 'pwa_floating_install_dismissed';

function readDismissedFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(FLOATING_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

function writeDismissedFlag() {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(FLOATING_DISMISS_KEY, '1');
  } catch {
    // Ignore restricted sessionStorage
  }
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'floating' }) => {
  const { isInstallable, isInstalled, isIOS, install, prepareOfflineAssets } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const modalCount = useStore((state) => state.modalCount);
  const offlineBannerDismissed = useStore((state) => state.offlineBannerDismissed);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isDismissed, setIsDismissed] = useState(() => readDismissedFlag());

  useModalBackHandler(showIOSGuide, () => setShowIOSGuide(false), 'ios_install_guide');
  useScrollLock(showIOSGuide);

  const iosGuideModal = showIOSGuide ? (
    <div
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={() => setShowIOSGuide(false)}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-emerald-500/20 text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-black text-slate-900 dark:text-white">
            تثبيت التطبيق على iOS
          </h3>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="إغلاق نافذة التثبيت"
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500"
          >
            <X size={16} />
          </button>
        </div>
        <ol className="space-y-3 text-sm text-slate-600 dark:text-slate-300 font-medium">
          <li className="flex items-center gap-2.5">
            <Share size={18} className="text-primary dark:text-emerald-400 shrink-0" />
            <span>1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح Safari.</span>
          </li>
          <li className="flex items-center gap-2.5">
            <PlusSquare size={18} className="text-primary dark:text-emerald-400 shrink-0" />
            <span>2. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</span>
          </li>
        </ol>
        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="mt-6 w-full rounded-2xl bg-primary dark:bg-emerald-500 py-2.5 text-sm font-black text-white active:scale-95 transition-all"
        >
          فهمت
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'card') {
    if (isInstalled) {
      return null;
    }

    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={() => void install()}
          className="w-full flex items-center justify-between gap-2 p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 transition-all active:scale-[0.98]"
        >
          <div className="flex items-center gap-3 text-right min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-primary dark:bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Download size={20} />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">تثبيت التطبيق على جهازك</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">يعمل بالكامل بدون إنترنت كتطبيق مستقل</p>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-black shrink-0">
            تثبيت
          </span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => {
              void prepareOfflineAssets();
              setShowIOSGuide(true);
            }}
            className="w-full flex items-center justify-between gap-2 p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 transition-all active:scale-[0.98]"
          >
            <div className="flex items-center gap-3 text-right min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-primary dark:bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Smartphone size={20} />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">تثبيت على آيفون / آيباد</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">أضف التطبيق إلى الشاشة الرئيسية</p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-black shrink-0">
              الخطوات
            </span>
          </button>
          {iosGuideModal}
        </>
      );
    }

    return null;
  }

  const showFloating = shouldShowFloatingInstallBanner({
    isInstalled,
    isInstallable,
    isIOS,
    isDismissed,
    hasOpenModal: modalCount > 0,
  });

  const offlineState = resolveOfflineDisplayState({
    isOnline,
    isBannerDismissed: offlineBannerDismissed,
  });
  const isOfflineBannerVisible = offlineState === 'banner';

  const handleInstallAction = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      void prepareOfflineAssets();
      setShowIOSGuide(true);
    }
  };

  const handleDismiss = () => {
    writeDismissedFlag();
    setIsDismissed(true);
  };

  return (
    <>
      <AnimatePresence>
        {showFloating && (
          <motion.div
            role="region"
            aria-label='تثبيت تطبيق "المصحف الشريف"'
            data-testid="floating-pwa-install"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={`fixed left-1/2 -translate-x-1/2 z-[54] w-[calc(100vw-1.5rem)] max-w-md transition-[bottom] duration-200 ${
              isOfflineBannerVisible
                ? 'bottom-[calc(9.25rem+env(safe-area-inset-bottom))]'
                : 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))]'
            }`}
          >
            <div className="glass rounded-2xl p-3 card-shadow border border-emerald-500/25 dark:border-emerald-400/25 bg-white/95 dark:bg-slate-900/95 flex items-center gap-2.5 shadow-xl">
              <div className="w-9 h-9 rounded-xl bg-primary dark:bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                {isInstallable ? <Download size={18} /> : <Smartphone size={18} />}
              </div>
              <p className="flex-1 min-w-0 text-xs font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
                تثبيت تطبيق "المصحف الشريف" على الهاتف لاستخدامه بدون إنترنت
              </p>
              <button
                type="button"
                onClick={handleInstallAction}
                data-testid="floating-pwa-install-btn"
                className="px-3.5 py-2 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-black active:scale-95 transition-all shrink-0 shadow-sm"
              >
                تثبيت
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="إغلاق نافذة تثبيت التطبيق"
                data-testid="dismiss-pwa-install"
                className="w-7 h-7 rounded-full bg-black/5 dark:bg-white/10 text-slate-500 dark:text-slate-400 hover:bg-black/10 dark:hover:bg-white/15 active:scale-90 flex items-center justify-center transition-all shrink-0"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {iosGuideModal}
    </>
  );
};
