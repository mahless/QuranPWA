import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lightbulb, BookOpen, Headphones } from 'lucide-react';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import AyahNumber from './AyahNumber';
import { FormattedQuranText } from './FormattedQuranText';
import { formatStoryContent } from '../utils/textFormatters';

interface VerseExplanationModalProps {
  isOpen: boolean;
  onClose: () => void;
  verseText: string;
  surahName?: string;
  ayahNumber?: number;
  explanation: string;
  wordMeanings?: { w: string; m: string }[];
  sourceLabel?: string;
  onPlayFromVerse?: () => void;
}

export default function VerseExplanationModal({ 
  isOpen, 
  onClose, 
  verseText, 
  surahName,
  ayahNumber,
  explanation,
  wordMeanings = [],
  sourceLabel = 'التفسير الميسر & السراج في غريب القرآن',
  onPlayFromVerse,
}: VerseExplanationModalProps) {
  
  // Handle hardware back button to close modal
  useModalBackHandler(isOpen, onClose, 'verse_explanation');
  useScrollLock(isOpen);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-emerald-950/60 z-[100] backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 rounded-[2.5rem] z-[110] w-[96%] max-w-2xl safe-modal overflow-hidden flex flex-col shadow-2xl border border-emerald-500/30"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 sm:px-6 py-3 border-b border-slate-100 dark:border-emerald-500/20 flex items-center justify-between gap-2 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                  <BookOpen size={20} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-black text-black dark:text-slate-100 leading-none mb-1 truncate">شرح الآية</h2>
                  <div className="flex items-center gap-1.5 opacity-80 min-w-0">
                    <span className="text-base quran-name text-emerald-600 dark:text-emerald-400 truncate">
                      سورة {surahName}
                    </span>
                    {ayahNumber && (
                      <AyahNumber number={ayahNumber} size="sm" className="text-emerald-600 dark:text-emerald-400 !text-[18px] shrink-0" />
                    )}
                  </div>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 active:bg-slate-200 dark:active:bg-slate-700 transition-colors shrink-0"
                title="إغلاق"
                aria-label="إغلاق"
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-grow overflow-y-auto overflow-x-hidden px-5 sm:px-6 py-4 custom-scrollbar no-scrollbar text-right break-words">
              <div className="space-y-6">
                {verseText && (
                  <div className="p-4 rounded-2xl bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/15 text-center space-y-3">
                    <p className="quran-text-center text-2xl leading-[1.72] text-slate-900 dark:text-emerald-50">
                      <FormattedQuranText text={verseText} />
                    </p>
                    {onPlayFromVerse && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={onPlayFromVerse}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary dark:bg-emerald-500 text-white text-xs sm:text-sm font-bold shadow-md shadow-primary/20 dark:shadow-emerald-500/20 active:scale-95 transition-transform"
                        >
                          <Headphones size={16} />
                          <span>الاستماع من هذه الآية</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Explanation Text */}
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-2">
                    <Lightbulb size={20} />
                    <span className="font-black text-sm uppercase tracking-widest">تفسير مبسط</span>
                  </div>
                  <div className="prose prose-sm dark:prose-invert max-w-none">
                    {explanation ? (
                      <div className="space-y-4 text-justify leading-normal text-base font-bold text-black dark:text-[#d4b483] whitespace-pre-line">
                        {formatStoryContent(explanation)}
                      </div>
                    ) : (
                      <div className="text-center py-10 space-y-3">
                        <p className="text-slate-400 dark:text-slate-500 font-bold">
                          عذراً، التفسير لهذه الآية سيتم إضافته قريباً...
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Word Meanings Section */}
                {wordMeanings && wordMeanings.length > 0 && (
                  <>
                    <div className="!mt-2">
                      <div className="h-px bg-slate-100 dark:bg-emerald-500/10 w-full" />
                    </div>
                    <div className="space-y-3 !mt-2">
                      <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-1">
                        <span className="font-black text-xs uppercase tracking-widest bg-emerald-500/10 px-2 py-0.5 rounded-md">معاني الكلمات</span>
                      </div>
                      <div className="space-y-2">
                        {wordMeanings.map((m, idx) => (
                          <div key={idx} className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                            <span className="quran-name text-xl font-normal text-primary dark:text-emerald-300">
                              <FormattedQuranText text={m.w} />
                            </span>
                            {': '}
                            <span>{formatStoryContent(m.m)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Footer Note */}
              <div className="pt-3 mt-3 border-t border-slate-100 dark:border-emerald-500/10 flex items-center justify-center gap-2">
                <span className="text-[11px] font-bold text-emerald-600/70 dark:text-emerald-400/70">
                  المصدر: {sourceLabel}
                </span>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
