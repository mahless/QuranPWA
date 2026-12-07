import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useModalBackHandler(showIOSGuide, () => setShowIOSGuide(false), 'ios_install_guide');
  useScrollLock(showIOSGuide);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    if (variant === 'card') {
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

    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="تثبيت التطبيق"
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-primary dark:text-emerald-400 border border-emerald-500/30 text-xs font-black active:scale-95 transition-all"
      >
        <Download size={14} />
        <span>تثبيت</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        {variant === 'card' ? (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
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
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            aria-label="تثبيت التطبيق على آيفون"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-primary dark:text-emerald-400 border border-emerald-500/30 text-xs font-black active:scale-95 transition-all"
          >
            <Download size={14} />
            <span>تثبيت</span>
          </button>
        )}

        {showIOSGuide && (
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
        )}
      </>
    );
  }

  return null;
};
