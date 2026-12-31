import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, CheckCircle2, Headphones, X } from 'lucide-react';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import { useAudioStore } from '../store/useAudioStore';
import { quranAudioController } from '../services/quranAudioController';
import { RECITERS, buildDownloadedAudioKey } from '../utils/quranAudioUtils';

export default function ReciterPickerModal() {
  const isOpen = useAudioStore((state) => state.isReciterModalOpen);
  const selectedReciterId = useAudioStore((state) => state.reciterId);
  const currentSurahId = useAudioStore((state) => state.currentSurahId);
  const downloadedMap = useAudioStore((state) => state.downloadedMap);
  const close = () => useAudioStore.getState().setReciterModalOpen(false);

  useModalBackHandler(isOpen, close, 'reciter_picker');
  useScrollLock(isOpen);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            key="reciter-picker-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-emerald-950/60 z-[120] backdrop-blur-sm"
            onClick={close}
          />
          <motion.div
            key="reciter-picker-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="اختيار القارئ"
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 20 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 rounded-[2rem] z-[130] w-[92%] max-w-md overflow-hidden shadow-2xl border border-emerald-500/25"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-emerald-500/15 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <Headphones size={20} />
                </div>
                <div className="min-w-0 text-right">
                  <h2 className="text-lg font-black text-slate-900 dark:text-slate-100 leading-tight">
                    اختيار القارئ
                  </h2>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                    تلاوة مرتلة برواية حفص عن عاصم
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="إغلاق اختيار القارئ"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 active:scale-95 transition-transform shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-2.5 max-h-[65vh] overflow-y-auto">
              {RECITERS.map((reciter) => {
                const isSelected = reciter.id === selectedReciterId;
                const isDownloadedHere =
                  currentSurahId !== null &&
                  Boolean(downloadedMap[buildDownloadedAudioKey(reciter.id, currentSurahId)]);
                return (
                  <button
                    key={reciter.id}
                    type="button"
                    onClick={() => void quranAudioController.selectReciter(reciter.id)}
                    aria-pressed={isSelected}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border text-right transition-all active:scale-[0.98] ${
                      isSelected
                        ? 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200 shadow-sm'
                        : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60 text-slate-800 dark:text-slate-100 hover:border-emerald-500/25'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-base truncate flex items-center gap-1.5">
                        <span className="truncate">{reciter.name}</span>
                        {isDownloadedHere && (
                          <span
                            title="محمّلة بدون إنترنت"
                            className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0"
                          >
                            <CheckCircle2 size={13} />
                            <span>محمّلة</span>
                          </span>
                        )}
                      </p>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                        {reciter.rewaya} • {reciter.style}
                      </p>
                    </div>
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        isSelected
                          ? 'bg-primary dark:bg-emerald-500 text-white'
                          : 'bg-slate-200/70 dark:bg-slate-700/70 text-transparent'
                      }`}
                    >
                      <Check size={15} strokeWidth={2.75} />
                    </div>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
