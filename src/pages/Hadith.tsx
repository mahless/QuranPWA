import React, { useState, useMemo, useEffect } from 'react';
import { Search, X, Book, Quote, Info, ChevronDown, ChevronUp, Lightbulb, CheckCircle2, Heart, Sparkles } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import hadithData from '../data/hadith/hadith01.json';
import { arabicIncludes, getArabicMatchScore } from '../utils/arabicUtils';
import { filterHadithsByFavorites } from '../utils/hadithFavorites';
import { useStore } from '../store/useStore';
import { formatHadithContent } from '../utils/textFormatters';
import HadithExplanationModal from '../components/HadithExplanationModal';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { useAccordionScrollAnchor } from '../hooks/useAccordionScrollAnchor';
import { useClampedOverflow } from '../hooks/useClampedOverflow';

type HadithItem = (typeof hadithData)[number];

export default function Hadith() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { favoriteHadiths, toggleFavoriteHadith } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<string>('الكل');
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(20);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [selectedHadith, setSelectedHadith] = useState<HadithItem | null>(null);

  useModalBackHandler(showInfoModal, () => setShowInfoModal(false), 'hadith_info');
  useScrollLock(showInfoModal);
  useModalBackHandler(isDropdownOpen, () => setIsDropdownOpen(false), 'hadith_book_dropdown');
  useScrollLock(isDropdownOpen);

  const focusedHadithId = useMemo(() => {
    const rawId = Number(searchParams.get('id'));
    return Number.isFinite(rawId) && rawId > 0 ? rawId : null;
  }, [searchParams]);

  const {
    expandedId,
    setExpandedId,
    headerWrapperRef,
    toggleExpand,
    scrollElementBelowHeader,
  } = useAccordionScrollAnchor<number>({
    elementIdPrefix: 'hadith-',
  });

  useEffect(() => {
    setDisplayLimit(20);
    setExpandedId(null);
  }, [searchQuery, selectedBook, showOnlyFavorites, setExpandedId]);

  const books = useMemo(() => {
    return ['الكل', ...Array.from(new Set(hadithData.map(h => h.book)))];
  }, []);

  const filteredHadiths = useMemo(() => {
    const baseList = filterHadithsByFavorites(hadithData, favoriteHadiths, showOnlyFavorites);

    const results = baseList.filter(h => {
      const matchesBook = selectedBook === 'الكل' || h.book === selectedBook;
      
      if (searchQuery.length < 2) return matchesBook;
      
      const matchesSearch =
        arabicIncludes(h.hadith, searchQuery) ||
        arabicIncludes(h.chapter, searchQuery) ||
        arabicIncludes(h.book, searchQuery) ||
        arabicIncludes(h.reference, searchQuery);

      return matchesBook && matchesSearch;
    });

    if (searchQuery.length >= 2) {
      return results.sort((a, b) => {
        const scoreA = Math.max(
          getArabicMatchScore(a.chapter, searchQuery) * 2, // Chapter matches are more important
          getArabicMatchScore(a.hadith, searchQuery),
          getArabicMatchScore(a.reference, searchQuery)
        );
        const scoreB = Math.max(
          getArabicMatchScore(b.chapter, searchQuery) * 2,
          getArabicMatchScore(b.hadith, searchQuery),
          getArabicMatchScore(b.reference, searchQuery)
        );
        return scoreB - scoreA;
      });
    }

    return results;
  }, [searchQuery, selectedBook, showOnlyFavorites, favoriteHadiths]);

  const displayedHadiths = useMemo(() => {
    return filteredHadiths.slice(0, displayLimit);
  }, [filteredHadiths, displayLimit]);

  const { overflowingIds, registerTextRef } = useClampedOverflow<number>(expandedId, [displayedHadiths]);

  useEffect(() => {
    if (!focusedHadithId) return;
    const idx = filteredHadiths.findIndex((h) => h.id === focusedHadithId);
    if (idx === -1) return;
    if (idx >= displayLimit) {
      setDisplayLimit(idx + 10);
      return;
    }
    const timer = window.setTimeout(() => {
      if (overflowingIds.has(focusedHadithId)) {
        setExpandedId(focusedHadithId);
      }
      scrollElementBelowHeader(focusedHadithId);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [focusedHadithId, filteredHadiths, displayLimit, overflowingIds, scrollElementBelowHeader, setExpandedId]);

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen">
      <div
        ref={headerWrapperRef}
        className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5"
      >
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <button 
            type="button"
            onClick={() => navigate(-1)}
            aria-label="رجوع"
            className="w-12 h-12 rounded-xl bg-emerald-500/10 flex items-center justify-center active:bg-emerald-500/20 transition-all overflow-hidden shrink-0 border border-emerald-500/20"
          >
            <img src="/icons/prophet_mosque_icon.png" alt="Back" className="w-10 h-10 object-contain shadow-sm" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-white truncate">من الصحيحين: البخاري ومسلم</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-bold truncate">
              أصح الأحاديث النبوية المتفق عليها ومفردات الصحيحين
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <OfflineHeaderButton />
            <button 
              type="button"
              onClick={() => setShowInfoModal(true)}
              aria-label="معلومات عن قسم الأحاديث"
              className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 active:bg-emerald-500/20 transition-colors shrink-0"
            >
              <Lightbulb size={20} />
            </button>
          </div>
        </header>
      </div>

      {/* Hadith List Header */}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-4 mt-2 px-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-lg font-black text-black dark:text-white">الأحاديث النبوية</h2>
          <div className="px-2.5 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full text-xs font-black shrink-0">
            {filteredHadiths.length} حديث
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowOnlyFavorites((prev) => !prev)}
          aria-pressed={showOnlyFavorites}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-black transition-all border shrink-0 ${
            showOnlyFavorites
              ? 'bg-rose-500 text-white border-rose-500 shadow-sm'
              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20 active:bg-rose-500/20'
          }`}
        >
          <Heart size={13} className={showOnlyFavorites || favoriteHadiths.length > 0 ? 'fill-current' : ''} />
          <span>المفضلة ({favoriteHadiths.length})</span>
        </button>
      </div>

      {/* Search and Filters */}
      <div className="mb-4 flex flex-row gap-2 relative">
        {/* Dropdown Filter (1/3) */}
        <div className="relative flex-1">
          <button
            type="button"
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="w-full glass px-4 py-3.5 rounded-2xl card-shadow flex items-center justify-between text-slate-700 dark:text-slate-200 border border-transparent"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <Book size={16} className="text-emerald-500 shrink-0" />
              <span className="font-bold text-[10px] xs:text-xs truncate">{selectedBook}</span>
            </div>
            <ChevronDown 
              size={16} 
              className={`transition-transform duration-300 shrink-0 ${isDropdownOpen ? 'rotate-180' : ''}`} 
            />
          </button>

          <AnimatePresence>
            {isDropdownOpen && (
              <>
                <div 
                  className="fixed inset-0 z-[60]" 
                  onClick={() => setIsDropdownOpen(false)} 
                />
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  className="absolute right-0 mt-2 p-1.5 glass rounded-2xl card-shadow z-[70] max-h-60 overflow-y-auto min-w-full w-max max-w-[calc(100vw-32px)]"
                >
                  {books.map((book) => (
                    <button
                      type="button"
                      key={book}
                      onClick={() => {
                        setSelectedBook(book);
                        setIsDropdownOpen(false);
                      }}
                      className={`w-full text-right px-3 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                        selectedBook === book
                          ? 'bg-emerald-500 text-white'
                          : 'hover:bg-emerald-500/10 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {book}
                    </button>
                  ))}
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        {/* Search Input (2/3) */}
        <div className="relative flex-[2]">
          <div className="absolute inset-y-0 right-3.5 flex items-center pointer-events-none text-slate-400">
            <Search size={18} />
          </div>
          <input
            type="text"
            placeholder="البحث..."
            aria-label="البحث في الأحاديث"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full glass py-3.5 pr-10 pl-10 rounded-2xl card-shadow focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all text-sm dark:text-slate-100"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="مسح البحث"
              className="absolute inset-y-0 left-3 flex items-center text-slate-400"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-6">
        {displayedHadiths.length > 0 ? (
          <>
            {displayedHadiths.map((h, idx) => {
              const isFav = favoriteHadiths.includes(h.id);
              const isFocused = focusedHadithId === h.id;
              const isExpanded = expandedId === h.id;
              const isExpandable = overflowingIds.has(h.id) || isExpanded;
              return (
                <motion.div
                  id={`hadith-${h.id}`}
                  key={h.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx, 10) * 0.04 }}
                  className={`glass p-6 rounded-3xl card-shadow space-y-4 relative overflow-hidden transition-all ${
                    isFocused ? 'ring-2 ring-emerald-500/50 border border-emerald-500/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="p-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg shrink-0">
                        <Book size={16} />
                      </div>
                      <span className="text-xs font-black text-slate-400 uppercase tracking-widest truncate">{h.book}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-black text-emerald-600/60 dark:text-emerald-400/60">
                        #{h.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleFavoriteHadith(h.id)}
                        aria-label={isFav ? `إزالة الحديث رقم ${h.id} من المفضلة` : `حفظ الحديث رقم ${h.id} في المفضلة`}
                        aria-pressed={isFav}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                          isFav
                            ? 'bg-rose-500/15 text-rose-500 dark:text-rose-400'
                            : 'bg-black/5 dark:bg-white/5 text-slate-400 hover:text-rose-500 active:scale-90'
                        }`}
                      >
                        <Heart size={15} className={isFav ? 'fill-current' : ''} />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div
                      onClick={() => isExpandable && toggleExpand(h.id)}
                      className={`space-y-2 ${isExpandable ? 'cursor-pointer' : ''}`}
                    >
                      <div className="flex gap-2">
                        <Quote size={18} className="text-emerald-500 shrink-0 mt-1 opacity-40" />
                        <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 leading-normal flex-1">
                          {formatHadithContent(h.chapter, { inheritFontSize: false, compact: true })}
                        </h3>
                      </div>
                      
                      <p
                        ref={registerTextRef(h.id)}
                        className={`hadith-text text-xl sm:text-[22px] font-medium text-slate-800 dark:text-slate-100 py-2 ${
                          !isExpanded ? 'line-clamp-6' : ''
                        }`}
                      >
                        {formatHadithContent(h.hadith)}
                      </p>

                      {isExpandable && (
                        <div className="flex justify-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpand(h.id);
                            }}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-600 dark:text-emerald-400 py-1 px-2 rounded-full active:scale-95 transition-transform"
                          >
                            <span>{isExpanded ? 'طي الحديث' : 'عرض الحديث كاملاً'}</span>
                            {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 min-w-0">
                        <Info size={14} className="text-slate-400 shrink-0" />
                        <span className="text-xs text-slate-400 font-bold truncate">{h.reference}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedHadith(h)}
                        aria-label={`شرح الحديث رقم ${h.id}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full text-xs font-black active:bg-emerald-500/20 transition-colors border border-emerald-500/20 shrink-0"
                      >
                        <Sparkles size={12} />
                        <span>شرح الحديث</span>
                      </button>
                    </div>
                  </div>
                  
                  {/* Decoration */}
                  <div className="pointer-events-none absolute -bottom-8 -left-8 w-24 h-24 bg-emerald-500/5 rounded-full blur-2xl" />
                </motion.div>
              );
            })}
          
          {displayLimit < filteredHadiths.length && (
            <div className="flex justify-center pt-8">
              <button
                type="button"
                onClick={() => setDisplayLimit(prev => prev + 20)}
                className="px-8 py-3.5 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-full font-black active:scale-[0.95] transition-all flex items-center gap-2 border border-primary/20 dark:border-emerald-500/20 group"
              >
                تحميل المزيد
                <ChevronDown size={18} className="group-hover:translate-y-0.5 transition-transform opacity-70" />
              </button>
            </div>
          )}
        </>
        ) : (
          <div className="text-center py-20 space-y-4">
            <p className="text-slate-400 font-bold">
              {showOnlyFavorites && favoriteHadiths.length === 0
                ? 'لم تحفظ أي حديث في المفضلة بعد'
                : showOnlyFavorites
                  ? 'لا توجد أحاديث محفوظة تطابق بحثك'
                  : 'لم يتم العثور على أحاديث تطابق بحثك'}
            </p>
            {showOnlyFavorites && (
              <button
                type="button"
                onClick={() => setShowOnlyFavorites(false)}
                className="px-5 py-2.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-black border border-emerald-500/20"
              >
                عرض جميع الأحاديث
              </button>
            )}
          </div>
        )}
      </div>

      {/* Info Modal */}
      <AnimatePresence>
        {showInfoModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowInfoModal(false)}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="glass p-8 rounded-[32px] card-shadow z-[110] max-w-sm w-full relative overflow-hidden text-center space-y-6 safe-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-20 h-20 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto text-emerald-600 dark:text-emerald-400">
                <Lightbulb size={40} />
              </div>
              
              <div className="space-y-2">
                <div className="flex items-center justify-center gap-2 text-emerald-600 dark:text-emerald-400 font-black">
                  <CheckCircle2 size={18} />
                  <span>توضيح هام</span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-normal font-bold text-sm">
                  يضم هذا القسم ٤٧٦ حديثاً نبوياً مراجعاً وموثقاً من الصحيحين (صحيح البخاري وصحيح مسلم)؛ ويُذكر «متفق عليه» لما رواه الشيخان، ورقم الحديث في مصدره لما انفرد به أحدهما.
                </p>
                <p className="text-slate-500 dark:text-slate-400 font-bold text-xs leading-relaxed">
                  للاطلاع على السند الكامل أو مختلف الروايات، يرجى مراجعة صحيح البخاري وصحيح مسلم.
                </p>
              </div>

              <button
                onClick={() => setShowInfoModal(false)}
                className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-black text-sm card-shadow hover:bg-emerald-600 active:scale-[0.98] transition-all"
              >
                فهمت ذلك
              </button>

              {/* Decoration */}
              <div className="absolute -top-12 -right-12 w-32 h-32 bg-emerald-500/5 rounded-full blur-3xl -z-10" />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <HadithExplanationModal
        isOpen={!!selectedHadith}
        onClose={() => setSelectedHadith(null)}
        book={selectedHadith?.book || ''}
        chapter={selectedHadith?.chapter || ''}
        explanation={selectedHadith?.explanation || ''}
      />
    </div>
  );
}
