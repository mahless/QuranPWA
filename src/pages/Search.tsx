import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Headphones,
  Quote,
  Scale,
  ScrollText,
  Search as SearchIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import surahsData from '../data/surahs.json';
import storiesData from '../data/stories.json';
import rulingsData from '../data/rulings.json';
import hadithData from '../data/hadith/hadith01.json';
import ruqyahData from '../data/ruqyah.json';
import azkarData from '../data/azkar.json';
import prophetData from '../data/prophet_muhammad.json';
import staticTafsirsData from '../data/static_tafsirs.json';
import versesData from '../data/verses_search.json';
import { useStore } from '../store/useStore';
import { quranAudioController } from '../services/quranAudioController';
import { normalizeArabic } from '../utils/arabicUtils';
import { FormattedQuranText } from '../components/FormattedQuranText';
import QuranVerse from '../components/QuranVerse';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { formatHadithContent, formatPeaceBeUponHim, formatStoryContent } from '../utils/textFormatters';
import {
  SearchTab,
  addRecentSearch,
  getSearchCategoryCounts,
  parseQuranReferenceQuery,
  removeRecentSearch,
  searchGlobalContent,
  searchVerses,
} from '../utils/searchUtils';

interface SurahMeta {
  number: number;
  name: string;
  versesCount?: number;
}

const surahsList = surahsData as SurahMeta[];
const surahNameMap: Record<number, string> = {};
surahsList.forEach((s) => {
  surahNameMap[s.number] = s.name;
});

// Pre-normalize all numbered verses once (exclude opening verse_0 Basmalah duplicates)
const normalizedVerses = (versesData as Array<{ s: number; v: number; t: string }>)
  .filter((v) => v.v > 0)
  .map((v) => ({
    s: v.s,
    v: v.v,
    t: v.t,
    surahName: surahNameMap[v.s] || `سورة ${v.s}`,
    normalizedText: normalizeArabic(v.t),
  }));

const RECENT_SEARCHES_KEY = 'quran_recent_searches_v1';
const VALID_TABS: readonly SearchTab[] = [
  'all',
  'verses',
  'hadiths',
  'rulings',
  'stories',
  'azkar',
  'ruqyah',
  'prophet',
  'tafsirs',
];

const TAB_ITEMS: ReadonlyArray<{ id: SearchTab; label: string }> = [
  { id: 'all', label: 'الكل' },
  { id: 'verses', label: 'القرآن' },
  { id: 'hadiths', label: 'الأحاديث' },
  { id: 'rulings', label: 'الأحكام' },
  { id: 'stories', label: 'القصص' },
  { id: 'azkar', label: 'الأذكار' },
  { id: 'ruqyah', label: 'الرقية' },
  { id: 'prophet', label: 'السيرة' },
  { id: 'tafsirs', label: 'التفسير' },
];

const QUICK_SUGGESTIONS: ReadonlyArray<{ query: string; hint: string }> = [
  { query: 'آية الكرسي', hint: 'البقرة · 255' },
  { query: 'سورة الكهف', hint: 'انتقال سريع للسورة' },
  { query: 'إن مع العسر يسرا', hint: 'بحث داخل الآيات' },
  { query: 'الصبر', hint: 'آيات وأحاديث وقصص' },
  { query: 'الرزق', hint: 'القرآن والمكتبة' },
  { query: 'أذكار الصباح', hint: 'قسم الأذكار' },
];

function loadRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length >= 2).slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

function isSearchTab(value: string | null): value is SearchTab {
  return value !== null && (VALID_TABS as readonly string[]).includes(value);
}

interface SearchProps {
  initialTab?: SearchTab;
}

export default function Search({ initialTab = 'all' }: SearchProps) {
  const { searchQuery, setSearchQuery } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const paramTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<SearchTab>(() =>
    isSearchTab(paramTab) ? paramTab : initialTab
  );
  const [showAllVerses, setShowAllVerses] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  // Sync URL query param `?q=` only on mount if provided
  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam && qParam.trim() && qParam !== searchQuery) {
      setSearchQuery(qParam);
    }
    if (isSearchTab(paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [paramTab]);

  // Reset verse expansion when query or tab changes
  useEffect(() => {
    setShowAllVerses(false);
  }, [searchQuery, activeTab]);

  const deferredQuery = useDeferredValue(searchQuery);
  const trimmedQuery = deferredQuery.trim();
  const hasQuery = trimmedQuery.length >= 2;

  const commitRecentSearch = useCallback((raw: string) => {
    setRecentSearches((prev) => {
      const next = addRecentSearch(prev, raw, 6);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const handleDeleteRecent = useCallback((item: string) => {
    setRecentSearches((prev) => {
      const next = removeRecentSearch(prev, item);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const handleClearAllRecent = useCallback(() => {
    setRecentSearches([]);
    saveRecentSearches([]);
  }, []);

  const handleSelectTab = useCallback(
    (tab: SearchTab) => {
      setActiveTab(tab);
      const nextParams = new URLSearchParams(searchParams);
      if (tab === 'all') {
        nextParams.delete('tab');
      } else {
        nextParams.set('tab', tab);
      }
      setSearchParams(nextParams, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  const handleApplySuggestion = useCallback(
    (query: string) => {
      setSearchQuery(query);
      commitRecentSearch(query);
    },
    [setSearchQuery, commitRecentSearch]
  );

  const handleClearQuery = useCallback(() => {
    setSearchQuery('');
    setShowAllVerses(false);
    inputRef.current?.focus();
  }, [setSearchQuery]);

  const handlePlayVerse = useCallback(
    (surahId: number, ayahNumber: number, e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (trimmedQuery.length >= 2) {
        commitRecentSearch(trimmedQuery);
      }
      void quranAudioController.playSurah(surahId, {
        startAyah: ayahNumber,
        autoPlay: true,
      });
    },
    [trimmedQuery, commitRecentSearch]
  );

  const referenceMatch = useMemo(
    () => (hasQuery ? parseQuranReferenceQuery(trimmedQuery, surahsList) : null),
    [hasQuery, trimmedQuery]
  );

  const verseSearch = useMemo(
    () => (hasQuery ? searchVerses(normalizedVerses, trimmedQuery) : { queryWords: [], matches: [], totalCount: 0 }),
    [hasQuery, trimmedQuery]
  );

  const globalResults = useMemo(
    () =>
      searchGlobalContent({
        query: trimmedQuery,
        surahs: surahsList,
        stories: storiesData as any[],
        rulings: rulingsData as any[],
        hadiths: hadithData as any[],
        ruqyah: ruqyahData as any[],
        azkar: azkarData as any,
        prophetSections: prophetData.sections as any[],
        tafsirs: staticTafsirsData as any[],
      }),
    [trimmedQuery]
  );

  const counts = useMemo(
    () => getSearchCategoryCounts(globalResults, verseSearch.totalCount, Boolean(referenceMatch)),
    [globalResults, verseSearch.totalCount, referenceMatch]
  );

  const isAllTab = activeTab === 'all';
  const showVersesSection = (isAllTab || activeTab === 'verses') && verseSearch.totalCount > 0;
  const showSurahsSection = (isAllTab || activeTab === 'verses') && globalResults.surahs.length > 0;
  const showReferenceCard = (isAllTab || activeTab === 'verses') && referenceMatch !== null;
  const showHadithsSection = (isAllTab || activeTab === 'hadiths') && globalResults.hadiths.length > 0;
  const showRulingsSection = (isAllTab || activeTab === 'rulings') && globalResults.rulings.length > 0;
  const showStoriesSection = (isAllTab || activeTab === 'stories') && globalResults.stories.length > 0;
  const showAzkarSection = (isAllTab || activeTab === 'azkar') && globalResults.azkar.length > 0;
  const showRuqyahSection = (isAllTab || activeTab === 'ruqyah') && globalResults.ruqyah.length > 0;
  const showProphetSection = (isAllTab || activeTab === 'prophet') && globalResults.prophet.length > 0;
  const showTafsirsSection = (isAllTab || activeTab === 'tafsirs') && globalResults.tafsirs.length > 0;

  const visibleVerses = isAllTab
    ? verseSearch.matches.slice(0, 5)
    : showAllVerses
      ? verseSearch.matches
      : verseSearch.matches.slice(0, 30);

  const visibleSurahs = isAllTab ? globalResults.surahs.slice(0, 4) : globalResults.surahs;
  const visibleHadiths = isAllTab ? globalResults.hadiths.slice(0, 4) : globalResults.hadiths;
  const visibleRulings = isAllTab ? globalResults.rulings.slice(0, 3) : globalResults.rulings;
  const visibleStories = isAllTab ? globalResults.stories.slice(0, 4) : globalResults.stories;
  const visibleAzkar = isAllTab ? globalResults.azkar.slice(0, 3) : globalResults.azkar;
  const visibleRuqyah = isAllTab ? globalResults.ruqyah.slice(0, 3) : globalResults.ruqyah;
  const visibleProphet = isAllTab ? globalResults.prophet.slice(0, 3) : globalResults.prophet;
  const visibleTafsirs = isAllTab ? globalResults.tafsirs.slice(0, 3) : globalResults.tafsirs;

  const currentTabCount = counts[activeTab];
  const hasAnyGlobalHit = counts.all > 0;

  const renderSectionHeader = (
    label: string,
    icon: React.ReactNode,
    totalCount: number,
    targetTab: SearchTab,
    shownCount: number
  ) => (
    <div className="flex items-center justify-between gap-3 mb-3 px-1">
      <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 min-w-0">
        <span className="text-primary dark:text-emerald-400 shrink-0">{icon}</span>
        <h2 className="text-base font-black truncate">{label}</h2>
        <span className="text-xs font-bold text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
          · {totalCount}
        </span>
      </div>
      {isAllTab && totalCount > shownCount && (
        <button
          type="button"
          onClick={() => handleSelectTab(targetTab)}
          className="text-xs font-black text-primary dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0 flex items-center gap-1 py-1.5 px-2 -mx-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span>عرض الكل</span>
          <ArrowLeft size={13} />
        </button>
      )}
    </div>
  );

  return (
    <div className="pb-28 pt-28 px-3 sm:px-4 max-w-4xl mx-auto w-full min-w-0">
      {/* Compact Floating Header */}
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-3 sm:px-4 py-1.5">
        <header className="glass rounded-2xl px-3.5 py-3.5 flex items-center justify-between gap-3 max-w-4xl mx-auto card-shadow overflow-hidden">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-slate-900 dark:text-slate-100 truncate">
              البحث
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate">
              القرآن الكريم والمكتبة في مكان واحد
            </p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      {/* Unified Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (searchQuery.trim().length >= 2) {
            commitRecentSearch(searchQuery);
          }
          inputRef.current?.blur();
        }}
        className="relative mb-4 mt-2 w-full min-w-0"
      >
        <div className="absolute inset-y-0 right-4 z-10 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
          <SearchIcon size={20} />
        </div>
        <input
          ref={inputRef}
          type="search"
          enterKeyHint="search"
          placeholder="ابحث في آية، 8:16، حديث، حكم، ذكر..."
          aria-label="البحث الموحد في القرآن الكريم والمكتبة"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && searchQuery) {
              e.preventDefault();
              handleClearQuery();
            }
          }}
          className="w-full glass py-4 pr-12 pl-12 rounded-2xl card-shadow text-base sm:text-lg font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary/30 dark:focus:ring-emerald-400/35 transition-shadow [&::-webkit-search-cancel-button]:hidden"
        />
        <AnimatePresence>
          {searchQuery.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.14 }}
              onClick={handleClearQuery}
              className="absolute inset-y-0 left-1.5 z-10 my-auto w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              title="مسح البحث"
              aria-label="مسح البحث"
            >
              <X size={18} />
            </motion.button>
          )}
        </AnimatePresence>
      </form>

      {/* Interactive Filter Tabs */}
      <div
        role="tablist"
        aria-label="تصفية نتائج البحث"
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-5 -mx-1 px-1"
      >
        {TAB_ITEMS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = hasQuery ? counts[tab.id] : null;
          const isDimmed = hasQuery && !isActive && count === 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => handleSelectTab(tab.id)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                isActive
                  ? 'bg-primary dark:bg-emerald-500 text-white shadow-sm'
                  : isDimmed
                    ? 'bg-black/[0.02] dark:bg-white/[0.03] text-slate-400 dark:text-slate-600 hover:text-slate-600 dark:hover:text-slate-400'
                    : 'bg-black/[0.04] dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-black/[0.07] dark:hover:bg-white/[0.1]'
              }`}
            >
              <span>{tab.label}</span>
              {count !== null && count > 0 && (
                <span
                  className={`text-[11px] tabular-nums font-black ${
                    isActive
                      ? 'text-white/85'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Results Area */}
      {!hasQuery ? (
        <div className="space-y-8 pt-1">
          {/* Recent Searches */}
          {recentSearches.length > 0 && (
            <section className="w-full min-w-0">
              <div className="flex items-center justify-between gap-2 mb-3 px-1">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Clock size={16} className="text-primary dark:text-emerald-400 shrink-0" />
                  <h2 className="text-sm font-black">آخر عمليات البحث</h2>
                </div>
                <button
                  type="button"
                  onClick={handleClearAllRecent}
                  className="text-xs font-bold text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 flex items-center gap-1 py-1.5 px-2 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <Trash2 size={13} />
                  <span>مسح السجل</span>
                </button>
              </div>
              <div className="glass rounded-2xl card-shadow divide-y divide-black/5 dark:divide-white/5 overflow-hidden">
                {recentSearches.map((item) => (
                  <div
                    key={item}
                    className="flex items-center justify-between gap-2 px-3.5 min-h-[48px] hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplySuggestion(item)}
                      className="flex-1 flex items-center gap-2.5 text-right py-2.5 min-w-0 text-sm sm:text-base font-bold text-slate-800 dark:text-slate-200 focus-visible:outline-none"
                    >
                      <Clock size={15} className="text-slate-400 dark:text-slate-500 shrink-0" />
                      <span className="truncate">{item}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRecent(item)}
                      aria-label={`إزالة ${item} من السجل`}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200 shrink-0 transition-colors"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Quick Discovery Suggestions */}
          <section className="w-full min-w-0">
            <div className="flex items-center gap-2 mb-3 px-1 text-slate-600 dark:text-slate-300">
              <Sparkles size={16} className="text-primary dark:text-emerald-400 shrink-0" />
              <h2 className="text-sm font-black">عمليات بحث شائعة</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {QUICK_SUGGESTIONS.map((sug) => (
                <button
                  key={sug.query}
                  type="button"
                  onClick={() => handleApplySuggestion(sug.query)}
                  className="glass rounded-2xl card-shadow px-4 py-3.5 text-right flex items-center justify-between gap-2 min-h-[56px] hover:bg-primary/[0.03] dark:hover:bg-emerald-500/[0.06] active:scale-[0.99] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {sug.query}
                    </div>
                    <div className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 truncate">
                      {sug.hint}
                    </div>
                  </div>
                  <ArrowLeft size={15} className="text-slate-300 dark:text-slate-600 shrink-0" />
                </button>
              ))}
            </div>
          </section>

          {/* Compact Tip */}
          <p className="text-center text-xs text-slate-400 dark:text-slate-500 px-4 leading-relaxed">
            يمكنك كتابة رقم السورة والآية مباشرة مثل <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums" dir="ltr">8:16</span> أو اسم السورة ورقم الآية مثل <span className="font-bold text-slate-600 dark:text-slate-300">الأنفال 16</span>
          </p>
        </div>
      ) : currentTabCount > 0 ? (
        <div className="space-y-8 w-full min-w-0">
          {/* Direct Reference Jump Card */}
          {showReferenceCard && referenceMatch && (
            <section className="w-full min-w-0" aria-label="انتقال مباشر للآية">
              <div className="glass rounded-2xl card-shadow p-4 flex items-center justify-between gap-3 border border-primary/20 dark:border-emerald-400/25">
                <Link
                  to={`/surahs/${referenceMatch.surahNumber}?v=${referenceMatch.ayahNumber}`}
                  onClick={() => commitRecentSearch(trimmedQuery)}
                  className="flex items-center gap-3 min-w-0 flex-1 focus-visible:outline-none"
                >
                  <div className="w-11 h-11 rounded-xl bg-primary/10 dark:bg-emerald-500/15 flex items-center justify-center text-primary dark:text-emerald-400 shrink-0">
                    <BookOpen size={20} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-primary dark:text-emerald-400">
                      انتقال مباشر
                    </div>
                    <div className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 truncate">
                      {referenceMatch.label
                        ? `${referenceMatch.label} — سورة ${referenceMatch.surahName} · آية ${referenceMatch.ayahNumber}`
                        : `سورة ${referenceMatch.surahName} · آية ${referenceMatch.ayahNumber}`}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={(e) =>
                      handlePlayVerse(referenceMatch.surahNumber, referenceMatch.ayahNumber, e)
                    }
                    aria-label={`الاستماع إلى سورة ${referenceMatch.surahName} آية ${referenceMatch.ayahNumber}`}
                    title="الاستماع من هذه الآية"
                    className="w-11 h-11 rounded-xl bg-primary dark:bg-emerald-500 text-white flex items-center justify-center active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <Headphones size={18} />
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* Surahs */}
          {showSurahsSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'السور',
                <BookOpen size={16} />,
                globalResults.surahs.length,
                'verses',
                visibleSurahs.length
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleSurahs.map((s) => (
                  <Link
                    key={s.number}
                    to={`/surahs/${s.number}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass px-4 py-3.5 rounded-2xl card-shadow flex items-center justify-between gap-2 min-w-0 text-slate-900 dark:text-slate-100 hover:text-primary dark:hover:text-emerald-400 active:scale-[0.99] transition-all"
                  >
                    <span className="text-xl quran-name truncate">سورة {s.name}</span>
                    <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                      سورة {s.number}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Verses */}
          {showVersesSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'الآيات القرآنية',
                <BookOpen size={16} />,
                verseSearch.totalCount,
                'verses',
                visibleVerses.length
              )}
              <div className="space-y-3 w-full min-w-0">
                {visibleVerses.map((v) => (
                  <div
                    key={`${v.s}-${v.v}`}
                    className="glass rounded-2xl card-shadow overflow-hidden transition-all"
                  >
                    <div className="px-4 py-2 flex items-center justify-between gap-2 border-b border-black/[0.04] dark:border-white/[0.05]">
                      <Link
                        to={`/surahs/${v.s}?v=${v.v}`}
                        onClick={() => commitRecentSearch(trimmedQuery)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-xs sm:text-sm"
                      >
                        <span className="quran-name text-base text-primary dark:text-emerald-400 truncate">
                          سورة {v.surahName}
                        </span>
                        <span aria-hidden="true" className="text-slate-400/70 dark:text-slate-500/70">
                          ·
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 font-bold tabular-nums shrink-0">
                          آية {v.v}
                        </span>
                      </Link>
                      <button
                        type="button"
                        onClick={(e) => handlePlayVerse(v.s, v.v, e)}
                        aria-label={`الاستماع إلى سورة ${v.surahName} آية ${v.v}`}
                        title="الاستماع من هذه الآية"
                        className="w-9 h-9 -my-0.5 rounded-xl flex items-center justify-center text-primary dark:text-emerald-400 hover:bg-primary/10 dark:hover:bg-emerald-500/15 active:scale-95 transition-all shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <Headphones size={16} />
                      </button>
                    </div>
                    <Link
                      to={`/surahs/${v.s}?v=${v.v}`}
                      onClick={() => commitRecentSearch(trimmedQuery)}
                      className="block px-4 py-3 hover:bg-black/[0.015] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <QuranVerse
                        text={v.t}
                        highlightWords={verseSearch.queryWords}
                        className="!my-0 !text-lg sm:!text-xl !leading-[1.85] text-slate-900 dark:text-slate-100"
                      />
                    </Link>
                  </div>
                ))}

                {isAllTab && verseSearch.totalCount > visibleVerses.length && (
                  <button
                    type="button"
                    onClick={() => handleSelectTab('verses')}
                    className="w-full py-3.5 rounded-2xl glass card-shadow text-sm sm:text-base font-black text-primary dark:text-emerald-400 hover:bg-primary/[0.04] dark:hover:bg-emerald-500/[0.06] active:scale-[0.99] transition-all tabular-nums"
                  >
                    عرض كل نتائج الآيات ({verseSearch.totalCount})
                  </button>
                )}

                {!isAllTab && !showAllVerses && verseSearch.totalCount > 30 && (
                  <button
                    type="button"
                    onClick={() => setShowAllVerses(true)}
                    className="w-full py-3.5 rounded-2xl glass card-shadow text-sm sm:text-base font-black text-primary dark:text-emerald-400 hover:bg-primary/[0.04] dark:hover:bg-emerald-500/[0.06] active:scale-[0.99] transition-all tabular-nums"
                  >
                    عرض باقي الآيات ({verseSearch.totalCount - 30} أخرى)
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Hadiths */}
          {showHadithsSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'الأحاديث النبوية',
                <Quote size={16} />,
                globalResults.hadiths.length,
                'hadiths',
                visibleHadiths.length
              )}
              <div className="space-y-2.5">
                {visibleHadiths.map((h) => (
                  <Link
                    key={`hadith-${h.id}`}
                    to={`/library/hadith?id=${h.id}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden active:scale-[0.99] transition-all"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1 min-w-0">
                      <span className="text-sm sm:text-base font-black text-slate-900 dark:text-slate-100 truncate min-w-0 flex-1">
                        {formatHadithContent(h.chapter, { inheritFontSize: false, compact: true })}
                      </span>
                      <span className="text-xs font-bold text-primary dark:text-emerald-400 shrink-0 max-w-[42%] truncate">
                        {h.reference}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed break-words">
                      {formatHadithContent(h.hadith, { inheritFontSize: false, compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Rulings */}
          {showRulingsSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'الأحكام القرآنية',
                <Scale size={16} />,
                globalResults.rulings.length,
                'rulings',
                visibleRulings.length
              )}
              <div className="space-y-2.5">
                {visibleRulings.map((r) => (
                  <Link
                    key={`ruling-${r.id}`}
                    to={`/rulings?id=${r.id}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden active:scale-[0.99] transition-all"
                  >
                    <div className="text-base font-black text-slate-900 dark:text-slate-100 break-words">
                      {r.title}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-2 break-words">
                      {formatStoryContent(r.summary, { compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Stories */}
          {showStoriesSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'القصص',
                <ScrollText size={16} />,
                globalResults.stories.length,
                'stories',
                visibleStories.length
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {visibleStories.map((s) => (
                  <Link
                    key={s.id}
                    to={`/stories/${s.id}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden font-bold text-slate-900 dark:text-slate-100 hover:text-primary dark:hover:text-emerald-400 active:scale-[0.99] transition-all break-words"
                  >
                    {formatPeaceBeUponHim(s.title)}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Azkar */}
          {showAzkarSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'الأذكار',
                <Sparkles size={16} />,
                globalResults.azkar.length,
                'azkar',
                visibleAzkar.length
              )}
              <div className="space-y-2.5">
                {visibleAzkar.map((a) => (
                  <Link
                    key={`azkar-${a.categoryId}-${a.id}`}
                    to={`/library/azkar/${a.categoryId}?id=${a.id}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden active:scale-[0.99] transition-all"
                  >
                    <div className="text-base font-black text-slate-900 dark:text-slate-100 break-words">
                      {a.title}
                    </div>
                    {a.isVerse ? (
                      <p className="quran-name text-base font-normal text-primary dark:text-emerald-300 mt-1 line-clamp-1 break-words">
                        <FormattedQuranText text={a.text} />
                      </p>
                    ) : (
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 break-words">
                        {formatStoryContent(a.text, { compact: true })}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Ruqyah */}
          {showRuqyahSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'الرقية الشرعية',
                <ShieldCheck size={16} />,
                globalResults.ruqyah.length,
                'ruqyah',
                visibleRuqyah.length
              )}
              <div className="space-y-2.5">
                {visibleRuqyah.map((item) => (
                  <Link
                    key={`ruqyah-${item.id}`}
                    to={`/library/ruqyah?id=${item.id}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden active:scale-[0.99] transition-all"
                  >
                    <div className="text-base font-black text-slate-900 dark:text-slate-100 break-words">
                      {formatPeaceBeUponHim(item.title)}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 break-words">
                      {item.source}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Prophet Biography */}
          {showProphetSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'السيرة النبوية',
                <BookOpen size={16} />,
                globalResults.prophet.length,
                'prophet',
                visibleProphet.length
              )}
              <div className="space-y-2.5">
                {visibleProphet.map((p) => (
                  <Link
                    key={`prophet-${p.globalIndex}`}
                    to={`/library/prophet-muhammad?topic=${p.globalIndex}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden active:scale-[0.99] transition-all"
                  >
                    <div className="text-base font-black text-slate-900 dark:text-slate-100 break-words">
                      {p.title}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 break-words">
                      {formatStoryContent(p.content, { compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Tafsirs */}
          {showTafsirsSection && (
            <section className="w-full min-w-0">
              {renderSectionHeader(
                'التفسير',
                <BookOpen size={16} />,
                globalResults.tafsirs.length,
                'tafsirs',
                visibleTafsirs.length
              )}
              <div className="space-y-2.5">
                {visibleTafsirs.map((t) => (
                  <Link
                    key={`tafsir-${t.originalIndex}`}
                    to={`/library/static-tafsirs?idx=${t.originalIndex}`}
                    onClick={() => commitRecentSearch(trimmedQuery)}
                    className="glass p-4 rounded-2xl card-shadow block w-full min-w-0 overflow-hidden active:scale-[0.99] transition-all"
                  >
                    <div className="text-lg quran-name text-slate-900 dark:text-slate-100 break-words">
                      تفسير سورة {t.surah} · آية {t.ayah_number}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 line-clamp-1 break-words">
                      {formatStoryContent(t.explanation, { compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="text-center py-16 px-4 space-y-4">
          <p className="text-base font-bold text-slate-500 dark:text-slate-400">
            لا توجد نتائج مطابقة داخل هذا القسم
          </p>
          {!isAllTab && hasAnyGlobalHit ? (
            <button
              type="button"
              onClick={() => handleSelectTab('all')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-sm font-black active:scale-95 transition-transform tabular-nums"
            >
              <span>عرض النتائج في الكل ({counts.all})</span>
            </button>
          ) : (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              جرّب كلمات أقصر أو اكتب مرجع آية مثل 8:16 أو آية الكرسي
            </p>
          )}
        </div>
      )}
    </div>
  );
}
