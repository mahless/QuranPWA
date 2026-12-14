import React, { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck, Heart, Sparkles, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ruqyahData from '../data/ruqyah.json';
import QuranVerse from '../components/QuranVerse';
import { formatPeaceBeUponHim } from '../utils/textFormatters';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { useAccordionScrollAnchor } from '../hooks/useAccordionScrollAnchor';
import { useClampedOverflow } from '../hooks/useClampedOverflow';

interface RuqyahItem {
  id: string;
  title: string;
  type: string;
  text: string;
  source: string;
}

export default function Ruqyah() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const focusedId = useMemo(() => searchParams.get('id'), [searchParams]);

  const {
    expandedId,
    setExpandedId,
    headerWrapperRef,
    toggleExpand,
    scrollElementBelowHeader,
  } = useAccordionScrollAnchor<string>({
    elementIdPrefix: 'ruqyah-',
  });

  const { overflowingIds, registerTextRef } = useClampedOverflow<string>(expandedId);

  useEffect(() => {
    if (!focusedId) return;
    const timer = window.setTimeout(() => {
      if (overflowingIds.has(focusedId)) {
        setExpandedId(focusedId);
      }
      scrollElementBelowHeader(focusedId);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [focusedId, overflowingIds, scrollElementBelowHeader, setExpandedId]);

  return (
    <div className="pb-28 pt-28 px-4 max-w-2xl mx-auto min-h-screen">
      <div
        ref={headerWrapperRef}
        className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5"
      >
        <nav className="glass rounded-2xl px-2.5 py-4 flex items-center justify-between gap-2 max-w-2xl mx-auto card-shadow overflow-hidden">
            <div className="flex items-center gap-0 min-w-0 flex-1">
              <button
                onClick={() => navigate(-1)}
                className="w-10 h-10 flex items-center justify-center text-slate-600 dark:text-slate-300 active:scale-90 transition-all shrink-0"
                title="الرجوع"
                aria-label="الرجوع"
              >
                <ArrowRight size={20} />
              </button>
              <div className="flex flex-col items-start pr-1 min-w-0 flex-1">
                <h1 className="text-lg font-black text-black dark:text-slate-100 truncate max-w-full">الرقية الشرعية</h1>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-bold leading-none truncate max-w-full">تحصين وشفاء</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <OfflineHeaderButton />
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <ShieldCheck size={20} />
              </div>
            </div>
        </nav>
      </div>

      <div className="space-y-6">
        {ruqyahData.map((item: RuqyahItem, index: number) => {
          const isExpanded = expandedId === item.id;
          const isExpandable = overflowingIds.has(item.id) || isExpanded;

          return (
            <motion.div
              key={item.id}
              id={`ruqyah-${item.id}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.05 }}
              onClick={() => isExpandable && toggleExpand(item.id)}
              className={`glass rounded-3xl card-shadow overflow-hidden border transition-all group ${
                isExpandable ? 'cursor-pointer' : ''
              } ${
                focusedId === item.id
                  ? 'border-emerald-500/50 ring-2 ring-emerald-500/40'
                  : 'border-transparent hover:border-emerald-500/20 dark:hover:border-emerald-500/20'
              }`}
            >
              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-inner shrink-0 ${
                      item.type === 'quran' 
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' 
                        : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    }`}>
                      {item.type === 'quran' ? <BookOpen size={16} /> : <Sparkles size={16} />}
                    </div>
                    <h3 className="text-lg font-black text-black dark:text-slate-100 min-w-0">{formatPeaceBeUponHim(item.title)}</h3>
                  </div>
                  <span className={`text-xs font-black px-2 py-1 rounded-lg uppercase tracking-wider shrink-0 ${
                    item.type === 'quran'
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                      : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
                  }`}>
                    {item.type === 'quran' ? 'قرآن كريم' : 'حديث نبوي'}
                  </span>
                </div>

                <div className="relative py-4 border-y border-black/5 dark:border-white/5 mb-4">
                  {item.type === 'quran' ? (
                    <QuranVerse
                      text={item.text}
                      clampToSixLines={!isExpanded}
                      textRef={registerTextRef(item.id)}
                      className="!my-0 !text-[24px] !leading-[1.72] text-slate-800 dark:text-slate-200"
                    />
                  ) : (
                    <p
                      ref={registerTextRef(item.id)}
                      className={`text-lg text-black/80 dark:text-slate-300 leading-normal font-black text-center ${
                        !isExpanded ? 'line-clamp-6' : ''
                      }`}
                    >
                      {formatPeaceBeUponHim(item.text)}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 px-1">
                  {isExpandable ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(item.id);
                      }}
                      aria-expanded={isExpanded}
                      className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-600 dark:text-emerald-400 shrink-0"
                    >
                      <span>{isExpanded ? 'طي النص' : 'عرض النص كاملاً'}</span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-slate-500 font-bold text-left">
                    <span>المصدر:</span>
                    <span>{item.source}</span>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        transition={{ delay: 0.8 }}
        className="mt-12 flex flex-col items-center justify-center text-center opacity-40 hover:opacity-100 transition-opacity"
      >
        <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500/50 mb-3">
          <Heart size={20} fill="currentColor" fillOpacity={0.1} />
        </div>
        <p className="text-xs text-black dark:text-white font-medium max-w-[200px] leading-normal">
          اللهم اشفِ كُل مريض، وعافِ كُل مبتلى، وارحم موتى المسلمين أجمعين.
        </p>
      </motion.div>
    </div>
  );
}
