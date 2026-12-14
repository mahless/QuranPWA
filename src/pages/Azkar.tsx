import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronDown, ChevronUp, Check, RotateCcw } from 'lucide-react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import azkarData from '../data/azkar.json';
import QuranVerse from '../components/QuranVerse';
import { getAzkarButtonLabel, getLocalDateKey } from '../utils/arabicUtils';
import { formatStoryContent } from '../utils/textFormatters';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { useAccordionScrollAnchor } from '../hooks/useAccordionScrollAnchor';
import { useClampedOverflow } from '../hooks/useClampedOverflow';

type AzkarCategory = 'morning_evening' | 'sleep' | 'waking_up' | 'food' | 'home' | 'washroom' | 'clothing' | 'travel' | 'general' | 'quick';

interface AzkarItem {
  id: number;
  title: string;
  text: string;
  count: number;
  reward?: string;
  note?: string;
  isVerse?: boolean;
}

export default function Azkar() {
  const { category } = useParams<{ category: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const focusedZikrId = useMemo(() => {
    const raw = searchParams.get('id');
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  }, [searchParams]);

  const selectedCategory = (category as AzkarCategory) || 'morning_evening';
  const hours = new Date().getHours();
  const isMorning = hours >= 4 && hours < 16;
  const timeKey = isMorning ? 'morning' : 'evening';
  const dateKey = getLocalDateKey();
  const storageKey = `azkar_counts_${selectedCategory}_${timeKey}_${dateKey}`;

  const readStoredCounts = (key: string): Record<number, number> => {
    try {
      const stored = localStorage.getItem(key);
      if (!stored) return {};
      const parsed = JSON.parse(stored);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  };

  const [counts, setCounts] = useState<Record<number, number>>(() => readStoredCounts(storageKey));

  const {
    expandedId,
    setExpandedId,
    headerWrapperRef,
    toggleExpand,
    scrollElementBelowHeader,
  } = useAccordionScrollAnchor({
    elementIdPrefix: 'zikr-',
  });

  // Dynamic Quick Azkar Logic
  const getQuickData = () => {
    if (selectedCategory === 'quick') {
      const timeData = isMorning ? (azkarData as any).quick_morning : (azkarData as any).quick_evening;
      return (timeData as AzkarItem[]) || [];
    }
    
    return ((azkarData as any)[selectedCategory] as AzkarItem[]) || [];
  };

  let data = getQuickData();

  const { overflowingIds, registerTextRef } = useClampedOverflow<number>(expandedId, [selectedCategory, data.length]);

  useEffect(() => {
    setCounts(readStoredCounts(storageKey));
  }, [storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(counts));
    } catch {
      // Ignore storage quota or private mode restrictions
    }
  }, [counts, storageKey]);

  useEffect(() => {
    if (focusedZikrId === null) return;
    const timer = window.setTimeout(() => {
      if (overflowingIds.has(focusedZikrId)) {
        setExpandedId(focusedZikrId);
      }
      scrollElementBelowHeader(focusedZikrId);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [focusedZikrId, overflowingIds, scrollElementBelowHeader, setExpandedId]);

  // Progress Calculation
  const totalItems = data.length;
  const completedItems = data.filter(zikr => (counts[zikr.id] || 0) >= zikr.count).length;
  const percentage = totalItems > 0 ? (completedItems / totalItems) * 100 : 0;

  const getHeaderInfo = () => {

    switch (selectedCategory) {
      case 'sleep':
        return {
          title: 'أذكار النوم',
          subtitle: 'سكينة وطمأنينة قبل المنام'
        };
      case 'waking_up':
        return {
          title: 'أذكار الاستيقاظ',
          subtitle: 'الحمد لله الذي أحيانا'
        };
      case 'food':
        return {
          title: 'أذكار الطعام',
          subtitle: 'بركة الرزق وحمد المنعم'
        };
      case 'home':
        return {
          title: 'أذكار المنزل',
          subtitle: 'تحصين البيت وعند الخروج'
        };
      case 'washroom':
        return {
          title: 'أذكار الخلاء',
          subtitle: 'أدعية الدخول والخروج'
        };
      case 'clothing':
        return {
          title: 'أذكار اللباس',
          subtitle: 'شكر الله على نِعمه'
        };
      case 'travel':
        return {
          title: 'أذكار السفر',
          subtitle: 'حفظ الله في الترحال'
        };
      case 'general':
        return {
          title: 'أذكار عامة',
          subtitle: 'بذكر الله تطمئن القلوب'
        };
      case 'quick':
        return {
          title: isMorning ? 'أذكار الصباح السريعة' : 'أذكار المساء السريعة',
          subtitle: isMorning ? 'ابدأ يومك بذكر الله في دقائق' : 'اختم يومك بذكر الله في دقائق'
        };
      case 'morning_evening':
      default:
        return {
          title: 'أذكار الصباح والمساء',
          subtitle: 'أفضل ما يفتتح به المسلم يومه ويختمه'
        };
    }
  };

  const header = getHeaderInfo();

  const incrementCount = (id: number, target: number) => {
    const current = counts[id] || 0;
    if (current < target) {
      setCounts(prev => ({ ...prev, [id]: current + 1 }));
      if (current + 1 === target && window.navigator.vibrate) {
        window.navigator.vibrate(50);
      }
    }
  };

  const resetCount = (id: number) => {
    setCounts(prev => ({ ...prev, [id]: 0 }));
  };

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen">
      <div
        ref={headerWrapperRef}
        className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5"
      >
        <header className="glass rounded-2xl px-2 py-3 flex flex-col gap-2 max-w-2xl mx-auto card-shadow overflow-hidden">
          <div className="flex items-center gap-3 w-full px-2 min-w-0">
            <button 
              type="button"
              onClick={() => {
                if (selectedCategory === 'quick') {
                  navigate('/library', { replace: true });
                } else {
                  navigate('/library/best-dhikr');
                }
              }}
              aria-label="الرجوع"
              className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
            >
              <ArrowRight size={20} />
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-lg font-black text-black dark:text-white leading-none truncate">{header.title}</h1>
              <p className="text-xs text-black/60 dark:text-slate-400 font-medium mt-1 truncate">
                {header.subtitle}
              </p>
            </div>
            <OfflineHeaderButton />
          </div>
          
          {selectedCategory === 'quick' && (
            <div className="w-full px-3 mb-1 mt-1">
              <div className="h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${percentage}%` }}
                  className="h-full rounded-full bg-gradient-to-l from-primary to-primary/60 dark:from-emerald-500 dark:to-emerald-400 shadow-[0_0_10px_rgba(20,184,166,0.8)] dark:shadow-[0_0_10px_rgba(16,185,129,0.8)]"
                  transition={{ duration: 1, ease: "easeOut" }}
                />
              </div>
            </div>
          )}
        </header>
      </div>

      <div className="space-y-4">
        {data.map((zikr) => {
          const currentCount = counts[zikr.id] || 0;
          const isDone = currentCount === zikr.count;
          const isFocused = focusedZikrId === zikr.id;
          const isExpanded = expandedId === zikr.id;
          const isLongText = overflowingIds.has(zikr.id);
          const isExpandable = Boolean(zikr.reward) || isLongText || isExpanded;

          return (
            <motion.div
              key={zikr.id}
              id={`zikr-${zikr.id}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className={`glass rounded-[2rem] card-shadow overflow-hidden border transition-all ${
                isDone 
                  ? 'border-emerald-500/50 bg-emerald-500/5 dark:bg-emerald-500/10' 
                  : isFocused
                    ? 'border-emerald-500/50 ring-2 ring-emerald-500/40'
                    : 'border-transparent active:border-emerald-500/20'
              }`}
            >
              <div 
                className={`p-4 pt-6 relative ${isExpandable ? 'cursor-pointer' : ''}`}
                onClick={() => isExpandable && toggleExpand(zikr.id)}
              >
                {isExpandable && (
                  <div className="absolute top-4 left-4 w-8 h-8 rounded-full flex items-center justify-center text-black/30 dark:text-white/30">
                    {isExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                  </div>
                )}

                {zikr.isVerse ? (
                  <QuranVerse
                    text={zikr.text}
                    clampToSixLines={!isExpanded}
                    textRef={registerTextRef(zikr.id)}
                    className={`!text-2xl !my-0.5 ${isExpandable ? 'px-7' : ''}`}
                  />
                ) : (
                  <p
                    ref={registerTextRef(zikr.id)}
                    dir="rtl"
                    className={`text-right text-sm font-bold text-black/80 dark:text-slate-200 leading-relaxed whitespace-pre-wrap ${
                      isExpandable ? 'pl-8' : ''
                    } ${!isExpanded ? 'line-clamp-6' : ''}`}
                  >
                    {formatStoryContent(zikr.text)}
                  </p>
                )}

                {isLongText && !isExpanded && (
                  <div className="mt-2 flex justify-center">
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                      اضغط لعرض الذكر كاملاً
                    </span>
                  </div>
                )}
                
                {zikr.note && (
                  <p dir="rtl" className="text-right text-xs text-emerald-600/70 dark:text-emerald-400/70 mt-3 font-medium italic">
                    * {zikr.note}
                  </p>
                )}
              </div>

              <div className="px-4 pb-4 flex items-center justify-between gap-3" dir="rtl">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    incrementCount(zikr.id, zikr.count);
                  }}
                  disabled={isDone}
                  className={`flex-1 h-12 rounded-full text-sm font-black transition-all flex items-center justify-center gap-2 ${
                    isDone
                      ? 'bg-emerald-500/10 text-emerald-500 cursor-default'
                      : 'bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 active:scale-[0.95]'
                  }`}
                >
                  {getAzkarButtonLabel(currentCount, zikr.count)}
                </button>
                
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-lg transition-all flex-shrink-0 ${
                  isDone 
                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30' 
                    : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                }`}>
                  {isDone ? <Check size={20} /> : `${currentCount}/${zikr.count}`}
                </div>

                {currentCount > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      resetCount(zikr.id);
                    }}
                    className="w-12 h-12 rounded-2xl bg-black/5 dark:bg-white/5 flex flex-shrink-0 items-center justify-center text-black/40 dark:text-white/40 active:bg-red-500/10 active:text-red-500 transition-colors"
                  >
                    <RotateCcw size={18} />
                  </button>
                )}
              </div>

              {expandedId === zikr.id && zikr.reward && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  <div className="px-5 pb-5 pt-1" dir="rtl">
                    <div className="pt-3.5 border-t border-black/5 dark:border-white/5">
                      <p className="text-xs font-bold text-emerald-600/70 dark:text-emerald-400/70 uppercase tracking-widest mb-1.5">فضل الذكر</p>
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed font-medium">
                        {formatStoryContent(zikr.reward)}
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
