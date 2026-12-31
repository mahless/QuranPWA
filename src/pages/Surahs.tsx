import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search as SearchIcon, LayoutGrid, Layers, X, HardDrive, Loader2 } from 'lucide-react';
import SurahCard from '../components/SurahCard';
import surahsData from '../data/surahs.json';
import juzMapping from '../data/juz_mapping.json';
import { Surah } from '../types/quran';
import { normalizeArabic, formatJuzLabel } from '../utils/arabicUtils';
import { getJuzRoute } from '../utils/quranRangeUtils';
import { computeBulkProgressPercent } from '../utils/bulkDownloadUtils';
import { getReciterById } from '../utils/quranAudioUtils';
import { useAudioStore } from '../store/useAudioStore';
import { quranAudioBulkDownload } from '../services/quranAudioBulkDownload';
import AyahNumber from '../components/AyahNumber';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { Link, useSearchParams } from 'react-router-dom';

export default function Surahs() {
  const [searchParams] = useSearchParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'surah' | 'juz'>(() =>
    searchParams.get('tab') === 'juz' ? 'juz' : 'surah'
  );

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'juz' || tabParam === 'surah') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    quranAudioBulkDownload.hydrateSavedTask();
  }, []);
  
  const downloadedMap = useAudioStore((state) => state.downloadedMap);
  const bulkDownload = useAudioStore((state) => state.bulkDownload);
  const setDownloadManagerOpen = useAudioStore((state) => state.setDownloadManagerOpen);

  const downloadedCount = useMemo(
    () => Object.keys(downloadedMap).length,
    [downloadedMap]
  );
  const showBulkBanner = bulkDownload.status === 'running' || bulkDownload.status === 'paused';
  const bulkPct = computeBulkProgressPercent(bulkDownload.completedCount, bulkDownload.totalCount);
  const bulkReciter = bulkDownload.reciterId ? getReciterById(bulkDownload.reciterId) : null;

  const normalizedQuery = normalizeArabic(searchQuery);
  const filteredSurahs = (surahsData as Surah[]).filter(surah => {
    const normalizedName = normalizeArabic(surah.name.toString());
    return normalizedName.includes(normalizedQuery) || 
           surah.number.toString().includes(searchQuery);
  });

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2 py-3 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <div className="flex-shrink-0 pr-2">
            <h1 className="text-lg font-black text-black dark:text-slate-100 leading-none">سور القرآن</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium mt-1">114 سورة</p>
          </div>
          
          <div className="flex-1 min-w-0 relative">
            <div className="absolute inset-y-0 right-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
              <SearchIcon size={16} />
            </div>
            <input
              type="text"
              placeholder="ابحث عن سورة..."
              aria-label="ابحث عن سورة"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-100/50 dark:bg-slate-800/50 py-2 pr-9 pl-9 rounded-xl text-lg focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all border border-transparent focus:bg-white dark:focus:bg-slate-800 dark:text-slate-100"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="absolute inset-y-0 left-2.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      <div className="mt-4"></div>

      <div className="mt-4 mb-5 space-y-3">
        <div className="flex items-center justify-center gap-2 max-w-md mx-auto">
          <div className="glass p-1.5 rounded-2xl flex items-center gap-1.5 card-shadow flex-1 max-w-xs">
            {([
              { id: 'surah', label: 'السور', icon: LayoutGrid },
              { id: 'juz', label: 'الأجزاء', icon: Layers }
            ] as const).map((tab) => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 relative py-2.5 rounded-xl flex items-center justify-center gap-2 transition-all duration-300 ${
                  activeTab === tab.id 
                  ? 'text-primary dark:text-emerald-400 font-black' 
                  : 'text-slate-400 dark:text-slate-500 font-bold hover:text-slate-600 dark:hover:text-slate-300'
                }`}
              >
                {activeTab === tab.id && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute inset-0 bg-primary/10 dark:bg-emerald-500/10 rounded-xl border border-primary/20 dark:border-emerald-500/20"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                )}
                <tab.icon size={18} className="relative z-10" />
                <span className="text-sm relative z-10">{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDownloadManagerOpen(true)}
            aria-label="مدير التنزيلات للاستماع بدون إنترنت"
            className="glass px-3 py-3 rounded-2xl card-shadow flex items-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-emerald-400 active:scale-95 transition-all shrink-0 border border-transparent hover:border-primary/20 dark:hover:border-emerald-500/20"
          >
            {bulkDownload.status === 'running' ? (
              <Loader2 size={17} className="animate-spin text-primary dark:text-emerald-400" />
            ) : (
              <HardDrive size={17} />
            )}
            <span className="text-xs font-black whitespace-nowrap">التنزيلات</span>
            {downloadedCount > 0 && (
              <span className="text-[11px] font-black text-primary dark:text-emerald-400">
                ({downloadedCount})
              </span>
            )}
          </button>
        </div>

        {showBulkBanner && bulkReciter && (
          <button
            type="button"
            onClick={() => setDownloadManagerOpen(true)}
            className="w-full glass px-3.5 py-2.5 rounded-2xl card-shadow border border-emerald-500/25 text-right space-y-1.5 active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-black text-slate-800 dark:text-slate-100 truncate">
                {bulkDownload.status === 'running'
                  ? `جارٍ تحميل ${bulkReciter.shortName}...`
                  : `تحميل ${bulkReciter.shortName} متوقف مؤقتًا`}
              </span>
              <span className="font-bold text-primary dark:text-emerald-400 shrink-0">
                {bulkDownload.completedCount} / {bulkDownload.totalCount} ({bulkPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full bg-primary dark:bg-emerald-400 transition-[width] duration-200"
                style={{ width: `${bulkPct}%` }}
              />
            </div>
          </button>
        )}
      </div>

      <div className="overflow-x-clip">
      <AnimatePresence mode="wait">
        {activeTab === 'surah' ? (
          <motion.div 
            key="surah-grid"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="grid grid-cols-1 gap-4"
          >
            {filteredSurahs.map((surah, index) => (
              <SurahCard key={surah.number} surah={surah as Surah} index={index} />
            ))}
            {filteredSurahs.length === 0 && (
              <div className="text-center py-20 space-y-3">
                <p className="text-slate-400 dark:text-slate-500 font-bold">لم يتم العثور على نتائج</p>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="px-4 py-2 rounded-xl bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-400 text-xs font-black active:scale-95 transition-transform"
                  >
                    عرض جميع السور
                  </button>
                )}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div 
            key="juz-grid"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="grid grid-cols-1 gap-3"
          >
            {juzMapping.map((juz, index) => {
              const startSurah = (surahsData as Surah[]).find(s => s.number === juz.surah);
              const isJuz30 = juz.juz === 30;
              return (
                <motion.div
                  key={juz.juz}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.02 }}
                >
                  <Link
                    to={getJuzRoute(juz)}
                    className="block glass p-2 rounded-2xl card-shadow active:scale-[0.98] transition-all border border-transparent active:border-primary/20"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <AyahNumber number={juz.juz} size="md" className="shrink-0" />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-2xl quran-name text-black dark:text-slate-100 flex items-center gap-2 truncate">
                            {formatJuzLabel(juz.juz)}
                          </h3>
                          {isJuz30 ? (
                            <p className="text-xs text-primary dark:text-emerald-400 font-bold mt-0.5 truncate">
                              صفحة واحدة متصلة • من <span className="text-sm quran-name">سورة النبأ</span> إلى <span className="text-sm quran-name">الناس</span>
                            </p>
                          ) : (
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
                              بدايةً من <span className="text-sm quran-name text-black/75 dark:text-slate-300">سورة {startSurah?.name || ''}</span> (آية {juz.ayah})
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="w-8 h-8 rounded-full bg-primary/5 dark:bg-emerald-500/5 flex items-center justify-center text-primary dark:text-emerald-400 shrink-0">
                        <Layers size={14} />
                      </div>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
