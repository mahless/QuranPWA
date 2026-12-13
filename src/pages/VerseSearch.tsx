import React, { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, ArrowRight, BookOpen, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import versesData from '../data/verses_search.json';
import surahsData from '../data/surahs.json';
import { normalizeArabic } from '../utils/arabicUtils';
import { searchVerses } from '../utils/searchUtils';
import QuranVerse from '../components/QuranVerse';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';

// Build a quick lookup for surah Arabic names
const surahNameMap: Record<number, string> = {};
(surahsData as any[]).forEach((s: any) => {
  surahNameMap[s.number] = s.name;
});

// Pre-normalize all numbered verse texts once for performance (exclude opening verse_0 Basmalah duplicates)
const normalizedVerses = (versesData as any[])
  .filter(v => v.v > 0)
  .map(v => ({
    s: v.s,
    v: v.v,
    t: v.t,
    surahName: surahNameMap[v.s] || `سورة ${v.s}`,
    normalizedText: normalizeArabic(v.t),
  }));

export default function VerseSearch() {
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const { queryWords, matches, totalCount } = useMemo(
    () => searchVerses(normalizedVerses, query),
    [query]
  );

  const results = useMemo(
    () => (showAll ? matches : matches.slice(0, 30)),
    [matches, showAll]
  );

  const handleClear = useCallback(() => {
    setQuery('');
    setShowAll(false);
  }, []);

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen w-full min-w-0">
      {/* Header */}
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <Link 
            to="/search"
            aria-label="الرجوع إلى البحث"
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
          >
            <ArrowRight size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-white leading-none truncate">البحث في الآيات</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium mt-1 truncate">
              ابحث في جميع آيات القرآن الكريم
            </p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      {/* Search Input */}
      <div className="mb-6 w-full min-w-0">
        <div className="relative">
          <SearchIcon size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="اكتب كلمة أو جزء من آية..."
            aria-label="البحث في آيات القرآن الكريم"
            value={query}
            onChange={e => { setQuery(e.target.value); setShowAll(false); }}
            className="w-full pr-12 pl-12 py-4 rounded-2xl glass card-shadow text-right text-black dark:text-white placeholder-slate-400 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-primary/30 dark:focus:ring-emerald-500/30 text-lg font-medium"
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="مسح البحث"
              className="absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-black/10 dark:bg-white/10 flex items-center justify-center"
            >
              <X size={12} className="text-black/60 dark:text-white/60" />
            </button>
          )}
        </div>
        {queryWords.length > 0 && (
          <p className="text-xs text-slate-400 dark:text-slate-500 mt-2 text-center">
            تم العثور على <span className="font-bold text-primary dark:text-emerald-400">{totalCount}</span> نتيجة
          </p>
        )}
      </div>

      {/* Results */}
      <AnimatePresence mode="wait">
        {results.length > 0 ? (
          <motion.div
            key="results"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-3 w-full min-w-0"
          >
            {results.map((v: any, idx: number) => (
              <motion.div
                key={`${v.s}-${v.v}-${idx}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx, 10) * 0.02 }}
                className="w-full min-w-0"
              >
                <Link
                  to={`/surahs/${v.s}?v=${v.v}`}
                  className="block w-full max-w-full min-w-0 glass rounded-2xl card-shadow overflow-hidden active:border-primary/20 dark:active:border-emerald-500/20 border border-transparent transition-all group"
                >
                  {/* Surah info bar */}
                  <div className="px-4 py-2 bg-primary/5 dark:bg-emerald-500/5 flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <BookOpen size={12} className="text-primary dark:text-emerald-400 shrink-0" />
                      <span className="text-sm quran-name text-primary dark:text-emerald-400 truncate">
                        سورة {v.surahName}
                      </span>
                    </div>
                    <span className="text-xs text-slate-400 dark:text-slate-500 font-medium shrink-0">
                      آية {v.v}
                    </span>
                  </div>
                  {/* Verse text */}
                  <div className="px-4 py-3 w-full min-w-0 overflow-hidden">
                    <QuranVerse 
                      text={v.t} 
                      className="!my-0 !text-lg !leading-[1.72] text-black/90 dark:text-white/90 active:text-primary dark:active:text-emerald-400 transition-colors" 
                    />
                  </div>
                </Link>
              </motion.div>
            ))}
            
            {/* Show more button */}
            {!showAll && totalCount > 30 && (
              <motion.button
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                onClick={() => setShowAll(true)}
                className="w-full py-3 rounded-2xl glass card-shadow text-lg font-bold text-primary dark:text-emerald-400 active:bg-primary/5 dark:active:bg-emerald-500/5 transition-colors"
              >
                عرض جميع النتائج ({totalCount})
              </motion.button>
            )}
          </motion.div>
        ) : queryWords.length > 0 ? (
          <motion.div
            key="no-results"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-20"
          >
            <p className="text-slate-400 dark:text-slate-500">لا توجد آيات مطابقة لبحثك</p>
          </motion.div>
        ) : (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-20 opacity-20 dark:opacity-10 dark:text-slate-100"
          >
            <BookOpen size={80} className="mx-auto mb-4" />
            <p>ابدأ بكتابة كلمة للبحث في آيات القرآن</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
