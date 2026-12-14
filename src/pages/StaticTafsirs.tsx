import React, { useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import staticTafsirs from '../data/static_tafsirs.json';
import QuranVerse from '../components/QuranVerse';
import { formatStoryContent } from '../utils/textFormatters';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { useAccordionScrollAnchor } from '../hooks/useAccordionScrollAnchor';

export default function StaticTafsirs() {
  const [searchParams] = useSearchParams();
  const focusedIdx = useMemo(() => {
    const raw = searchParams.get('idx');
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 && parsed < staticTafsirs.length ? parsed : null;
  }, [searchParams]);

  const {
    expandedId,
    setExpandedId,
    headerWrapperRef,
    toggleExpand,
    scrollElementBelowHeader,
  } = useAccordionScrollAnchor({
    elementIdPrefix: 'tafsir-',
    initialExpandedId: focusedIdx,
  });

  useEffect(() => {
    if (focusedIdx === null) return;
    setExpandedId(focusedIdx);
    const timer = window.setTimeout(() => {
      scrollElementBelowHeader(focusedIdx);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [focusedIdx, scrollElementBelowHeader, setExpandedId]);

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen">
      <div
        ref={headerWrapperRef}
        className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5"
      >
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <Link 
            to="/library"
            aria-label="الرجوع إلى المكتبة"
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
          >
            <ArrowRight size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-white leading-none truncate">تفاسير بعض الآيات</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium mt-1 truncate">
              مجموعة مختارة من الآيات وتفاسيرها
            </p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      <div className="space-y-4">
        {staticTafsirs.map((item, index) => (
          <motion.div
            key={index}
            id={`tafsir-${index}`}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            className={`glass rounded-[2rem] card-shadow overflow-hidden border transition-all ${
              focusedIdx === index
                ? 'border-primary/50 dark:border-emerald-500/50 ring-2 ring-primary/30 dark:ring-emerald-500/30'
                : 'border-transparent active:border-primary/20 dark:active:border-emerald-500/20'
            }`}
          >
            <div 
              className="p-4 cursor-pointer"
              onClick={() => toggleExpand(index)}
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                   <div className="w-8 h-8 rounded-xl bg-primary/10 dark:bg-emerald-500/10 flex items-center justify-center text-primary dark:text-emerald-400 font-bold text-xs shadow-inner">
                     {index + 1}
                   </div>
                   <div>
                     <h3 className="text-xl quran-name text-black dark:text-white leading-none">
                       سورة {item.surah}
                     </h3>
                     <p className="text-xs text-black/50 dark:text-slate-500 mt-1">آية {item.ayah_number}</p>
                   </div>
                </div>
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-black/20 dark:text-white/20">
                  {expandedId === index ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </div>
              </div>

              <div className="text-center px-2">
                <QuranVerse text={item.text} className="!my-2 !text-[22px] !leading-relaxed text-black/90 dark:text-white/95" />
              </div>
            </div>

            {expandedId === index && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                <div className="px-5 pb-6 pt-1">
                  <div className="pt-4 border-t border-black/5 dark:border-white/5">
                    <div className="flex items-center gap-2 mb-3 text-primary dark:text-emerald-400">
                      <Sparkles size={16} />
                      <span className="text-xs font-bold uppercase tracking-wider">التفسير والتدبر</span>
                    </div>
                    <p className="text-lg text-black/80 dark:text-slate-300 leading-normal text-right font-medium">
                      {formatStoryContent(item.explanation)}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
