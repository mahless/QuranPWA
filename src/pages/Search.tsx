import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, Book, ScrollText, X, BookOpen, ArrowRight, Scale, ShieldCheck, Quote } from 'lucide-react';
import { Link } from 'react-router-dom';
import surahsData from '../data/surahs.json';
import storiesData from '../data/stories.json';
import rulingsData from '../data/rulings.json';
import hadithData from '../data/hadith/hadith01.json';
import ruqyahData from '../data/ruqyah.json';
import azkarData from '../data/azkar.json';
import prophetData from '../data/prophet_muhammad.json';
import staticTafsirsData from '../data/static_tafsirs.json';
import { useStore } from '../store/useStore';
import { FormattedQuranText } from '../components/FormattedQuranText';
import { formatHadithContent, formatPeaceBeUponHim, formatStoryContent } from '../utils/textFormatters';
import { searchGlobalContent } from '../utils/searchUtils';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';

export default function Search() {
  const { searchQuery, setSearchQuery } = useStore();

  const results = useMemo(
    () =>
      searchGlobalContent({
        query: searchQuery,
        surahs: surahsData as any[],
        stories: storiesData as any[],
        rulings: rulingsData as any[],
        hadiths: hadithData as any[],
        ruqyah: ruqyahData as any[],
        azkar: azkarData as any,
        prophetSections: prophetData.sections as any[],
        tafsirs: staticTafsirsData as any[],
      }),
    [searchQuery]
  );

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto w-full min-w-0">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center justify-between gap-2 max-w-2xl mx-auto card-shadow overflow-hidden">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-slate-100 truncate">البحث الشامل</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium truncate">ابحث في السور، الأحاديث، الأحكام، القصص، والأذكار</p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      <div className="relative mb-8 mt-4 w-full min-w-0">
        <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
          <SearchIcon size={20} />
        </div>
        <input
          type="text"
          placeholder="اكتب ما تبحث عنه..."
          aria-label="البحث الشامل في التطبيق"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full glass py-5 pr-12 pl-12 rounded-3xl card-shadow focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-lg dark:text-slate-100 dark:focus:bg-slate-800/80"
        />
        <AnimatePresence>
          {searchQuery.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              onClick={() => setSearchQuery('')}
              className="absolute inset-y-0 left-4 flex items-center text-slate-400 active:text-primary dark:text-slate-500 dark:active:text-emerald-400 transition-colors"
              title="مسح البحث"
              aria-label="مسح البحث"
            >
              <X size={20} />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Quick Access to Verse Search */}
      <Link
        to="/verse-search"
        className="block w-full max-w-full min-w-0 overflow-hidden mb-6 glass rounded-2xl card-shadow p-4 border border-primary/10 dark:border-emerald-500/10 active:border-primary/30 dark:active:border-emerald-500/30 transition-all group"
      >
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-primary/10 dark:bg-emerald-500/10 flex items-center justify-center shrink-0">
              <BookOpen size={18} className="text-primary dark:text-emerald-400" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-bold text-black dark:text-white truncate">البحث في الآيات</h3>
              <p className="text-xs text-slate-400 dark:text-slate-500 truncate">ابحث في جميع آيات القرآن الكريم</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-full text-xs font-black border border-primary/20 dark:border-emerald-500/20 active:scale-95 transition-all shrink-0 whitespace-nowrap">
            <span>ابدأ البحث</span>
            <ArrowRight size={14} className="rotate-180" />
          </div>
        </div>
      </Link>

      {results.hasResults ? (
        <div className="space-y-8 w-full min-w-0">
          {results.surahs.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Book size={16} className="shrink-0" /> السور
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.surahs.map((s) => (
                  <Link key={s.number} to={`/surahs/${s.number}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden break-words text-xl quran-name text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    سورة {s.name}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.hadiths.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Quote size={16} className="shrink-0" /> الأحاديث النبوية
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.hadiths.map((h) => (
                  <Link key={`hadith-${h.id}`} to={`/library/hadith?id=${h.id}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    <div className="flex items-center justify-between gap-2 mb-1 min-w-0">
                      <span className="text-base font-black truncate min-w-0 flex-1">{formatHadithContent(h.chapter, { inheritFontSize: false, compact: true })}</span>
                      <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 shrink-0 max-w-[42%] truncate">{h.reference}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-normal line-clamp-2 leading-relaxed break-words">
                      {formatHadithContent(h.hadith, { inheritFontSize: false, compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.rulings.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Scale size={16} className="shrink-0" /> الأحكام القرآنية
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.rulings.map((r) => (
                  <Link key={`ruling-${r.id}`} to={`/rulings?id=${r.id}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    <div className="text-lg break-words">{r.title}</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-1 line-clamp-2 break-words">
                      {formatStoryContent(r.summary, { compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.stories.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <ScrollText size={16} className="shrink-0" /> القصص
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.stories.map((s) => (
                  <Link key={s.id} to={`/stories/${s.id}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden break-words font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    {formatPeaceBeUponHim(s.title)}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.ruqyah.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <ShieldCheck size={16} className="shrink-0" /> الرقية الشرعية
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.ruqyah.map((item) => (
                  <Link key={`ruqyah-${item.id}`} to={`/library/ruqyah?id=${item.id}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    <div className="text-lg break-words">{formatPeaceBeUponHim(item.title)}</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-normal mt-1 line-clamp-1 break-words">
                      {item.source}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.azkar.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Book size={16} className="shrink-0" /> الأذكار
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.azkar.map((a) => (
                  <Link key={`azkar-${a.categoryId}-${a.id}`} to={`/library/azkar/${a.categoryId}?id=${a.id}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    <div className="text-lg break-words">{a.title}</div>
                    {a.isVerse ? (
                      <p className="quran-name text-base font-normal text-primary dark:text-emerald-300 mt-1 line-clamp-1 break-words">
                        <FormattedQuranText text={a.text} />
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 font-normal mt-1 line-clamp-1 break-words">
                        {formatStoryContent(a.text, { compact: true })}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.prophet.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Book size={16} className="shrink-0" /> السيرة النبوية
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.prophet.map((p) => (
                  <Link key={`prophet-${p.globalIndex}`} to={`/library/prophet-muhammad?topic=${p.globalIndex}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    <div className="text-lg break-words">{p.title}</div>
                    <p className="text-xs text-slate-500 font-normal mt-1 line-clamp-1 break-words">
                      {formatStoryContent(p.content, { compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {results.tafsirs.length > 0 && (
            <section className="w-full min-w-0">
              <h3 className="text-lg font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Book size={16} className="shrink-0" /> التفسير
              </h3>
              <div className="flex flex-col gap-3 w-full min-w-0">
                {results.tafsirs.map((t) => (
                  <Link key={`tafsir-${t.originalIndex}`} to={`/library/static-tafsirs?idx=${t.originalIndex}`} className="glass p-4 rounded-2xl card-shadow block w-full max-w-full min-w-0 overflow-hidden font-bold text-black dark:text-slate-200 active:text-primary dark:active:text-emerald-400 transition-colors">
                    <div className="text-xl quran-name break-words">تفسير سورة {t.surah} - آية {t.ayah_number}</div>
                    <p className="text-xs text-slate-500 font-normal mt-1 line-clamp-1 break-words">
                      {formatStoryContent(t.explanation, { compact: true })}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : searchQuery.trim().length > 1 ? (
        <div className="text-center py-20">
          <p className="text-slate-400 dark:text-slate-500">لا توجد نتائج مطابقة لبحثك</p>
        </div>
      ) : (
        <div className="text-center py-20 opacity-20 dark:opacity-10 dark:text-slate-100">
          <SearchIcon size={80} className="mx-auto mb-4" />
          <p>ابدأ الكتابة للبحث</p>
        </div>
      )}
    </div>
  );
}
