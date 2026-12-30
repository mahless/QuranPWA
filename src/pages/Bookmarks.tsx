import React, { useMemo, useState } from 'react';
import { ArrowRight, Bookmark, Trash2, ChevronLeft, Heart, Book, Info } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { goToHomeRoot } from '../utils/backNavigationGuard';
import { useStore } from '../store/useStore';
import { formatJuzLabel } from '../utils/arabicUtils';
import { getBookmarkRoute } from '../utils/quranRangeUtils';
import hadithData from '../data/hadith/hadith01.json';
import { getFavoriteHadithsList } from '../utils/hadithFavorites';
import { formatHadithContent } from '../utils/textFormatters';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { ConfirmDialog } from '../components/ConfirmDialog';

type PendingDelete =
  | { type: 'bookmark'; id: string; label: string }
  | { type: 'hadith'; id: number; label: string }
  | null;

export default function Bookmarks() {
  const navigate = useNavigate();
  const { bookmarks, removeBookmark, favoriteHadiths, removeFavoriteHadith } = useStore();
  const savedHadiths = useMemo(
    () => getFavoriteHadithsList(hadithData, favoriteHadiths),
    [favoriteHadiths]
  );

  const [activeTab, setActiveTab] = useState<'quran' | 'hadith'>(() =>
    bookmarks.length === 0 && savedHadiths.length > 0 ? 'hadith' : 'quran'
  );
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);

  const totalCount = bookmarks.length + savedHadiths.length;

  const handleConfirmDelete = () => {
    if (!pendingDelete) return;
    if (pendingDelete.type === 'bookmark') {
      removeBookmark(pendingDelete.id);
    } else {
      removeFavoriteHadith(pendingDelete.id);
    }
    setPendingDelete(null);
  };

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <Link 
            to="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                goToHomeRoot(navigate, '/bookmarks');
              }
            }}
            aria-label="العودة للرئيسية"
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
          >
            <ArrowRight size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-white truncate">المفضلة</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium truncate">
              المحفوظات من القرآن والأحاديث ({totalCount})
            </p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      {/* Tabs */}
      <div className="bg-black/5 dark:bg-white/5 p-1.5 rounded-full flex mb-6 relative">
        {[
          { id: 'quran' as const, label: `القرآن (${bookmarks.length})` },
          { id: 'hadith' as const, label: `الأحاديث (${savedHadiths.length})` }
        ].map((tab) => (
          <button
            type="button"
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative flex-1 py-2 text-xs font-black transition-colors z-10 ${
              activeTab === tab.id
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            {activeTab === tab.id && (
              <motion.div
                layoutId="bookmarks-tab-highlight"
                className="absolute inset-0 bg-white dark:bg-slate-800 rounded-full shadow-sm border-[.5px] border-emerald-500 z-[-1]"
                transition={{ type: 'spring', stiffness: 500, damping: 35 }}
              />
            )}
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'quran' ? (
        bookmarks.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center py-20 text-center"
          >
            <div className="w-20 h-20 bg-primary/10 dark:bg-primary/20 rounded-full flex items-center justify-center mb-6 text-primary">
              <Bookmark size={40} />
            </div>
            <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">لا توجد علامات مرجعية</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-[260px]">
              احتفظ بالآيات والأجزاء التي تود الرجوع إليها لاحقاً هنا.
            </p>
          </motion.div>
        ) : (
          <div className="space-y-4">
            <AnimatePresence>
              {bookmarks.map((bookmark) => (
                <motion.div
                  key={bookmark.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="glass p-4 rounded-2xl card-shadow flex items-center justify-between gap-2 group bg-white/50 dark:bg-slate-800/50"
                >
                  <Link
                    to={getBookmarkRoute(bookmark)}
                    className="flex-1 min-w-0 flex flex-col"
                  >
                    <h3 className="text-xl quran-name text-slate-800 dark:text-slate-200 mb-1 leading-tight flex items-center flex-wrap gap-2">
                      سورة {bookmark.surahName}
                      {bookmark.juzNumber && (
                        <span className="text-sm quran-name bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 px-2.5 py-0.5 rounded-full">
                          {formatJuzLabel(bookmark.juzNumber)}
                        </span>
                      )}
                    </h3>
                    <p className="text-lg text-slate-500 dark:text-slate-400">
                      {bookmark.verseNumber ? `الآية ${bookmark.verseNumber}` : 'بداية السورة'}
                    </p>
                    <p className="text-xs text-slate-400 mt-2">
                      {new Date(bookmark.timestamp).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' })}
                    </p>
                  </Link>

                  <div className="flex items-center gap-2 pr-3 sm:pr-4 border-r border-slate-200 dark:border-slate-700/50 mr-1 sm:mr-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingDelete({
                          type: 'bookmark',
                          id: bookmark.id,
                          label: bookmark.verseNumber
                            ? `علامة سورة ${bookmark.surahName} (آية ${bookmark.verseNumber})`
                            : `علامة سورة ${bookmark.surahName}`,
                        })
                      }
                      aria-label={`حذف علامة سورة ${bookmark.surahName}`}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-red-500 active:bg-red-50 dark:active:bg-red-500/10 transition-colors"
                      title="حذف العلامة"
                    >
                      <Trash2 size={18} />
                    </button>
                    <Link 
                      to={getBookmarkRoute(bookmark)}
                      aria-label={`الذهاب إلى سورة ${bookmark.surahName}`}
                      className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary active:bg-primary active:text-white transition-colors"
                      title="الذهاب للعلامة"
                    >
                      <ChevronLeft size={20} />
                    </Link>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )
      ) : savedHadiths.length === 0 ? (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col items-center justify-center py-20 text-center"
        >
          <div className="w-20 h-20 bg-rose-500/10 dark:bg-rose-500/20 rounded-full flex items-center justify-center mb-6 text-rose-500">
            <Heart size={40} />
          </div>
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-200 mb-2">لا توجد أحاديث مفضلة</h2>
          <p className="text-base text-slate-500 dark:text-slate-400 max-w-[270px] mb-6">
            احفظ الأحاديث التي تود الرجوع إليها لاحقاً من قسم الأحاديث النبوية أو حديث اليوم.
          </p>
          <Link
            to="/library/hadith"
            className="px-6 py-3 rounded-full bg-emerald-500 text-white text-xs font-black card-shadow active:scale-95 transition-transform"
          >
            تصفح الأحاديث النبوية
          </Link>
        </motion.div>
      ) : (
        <div className="space-y-4">
          <AnimatePresence>
            {savedHadiths.map((h) => (
              <motion.div
                key={h.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="glass p-4 rounded-2xl card-shadow space-y-3 bg-white/50 dark:bg-slate-800/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-1.5 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-lg shrink-0">
                      <Book size={14} />
                    </div>
                    <span className="text-xs font-black text-slate-500 dark:text-slate-400 truncate">{h.book}</span>
                  </div>
                  <span className="text-xs font-black text-emerald-600/70 dark:text-emerald-400/70 shrink-0">#{h.id}</span>
                </div>

                <Link to={`/library/hadith?id=${h.id}`} className="block space-y-2">
                  <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 leading-normal">
                    {formatHadithContent(h.chapter, { inheritFontSize: false, compact: true })}
                  </h3>
                  <p className="hadith-text !text-base sm:!text-lg font-medium text-slate-800 dark:text-slate-100 line-clamp-4">
                    {formatHadithContent(h.hadith, { compact: true })}
                  </p>
                </Link>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200/70 dark:border-slate-700/50 gap-2">
                  <div className="flex items-center gap-1.5 text-slate-400 min-w-0">
                    <Info size={13} className="shrink-0" />
                    <span className="text-xs font-bold truncate">{h.reference}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setPendingDelete({
                          type: 'hadith',
                          id: h.id,
                          label: `الحديث رقم ${h.id}`,
                        })
                      }
                      aria-label={`إزالة الحديث رقم ${h.id} من المفضلة`}
                      className="w-9 h-9 rounded-full flex items-center justify-center text-red-500 active:bg-red-50 dark:active:bg-red-500/10 transition-colors"
                      title="إزالة من المفضلة"
                    >
                      <Trash2 size={17} />
                    </button>
                    <Link
                      to={`/library/hadith?id=${h.id}`}
                      aria-label={`فتح الحديث رقم ${h.id} في المكتبة`}
                      className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center text-primary active:bg-primary active:text-white transition-colors"
                      title="فتح الحديث"
                    >
                      <ChevronLeft size={18} />
                    </Link>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        modalId="bookmark_delete_confirm"
        title={pendingDelete?.type === 'hadith' ? 'إزالة الحديث من المفضلة؟' : 'حذف العلامة المرجعية؟'}
        description={
          pendingDelete
            ? `هل أنت متأكد من حذف ${pendingDelete.label}؟`
            : ''
        }
        confirmLabel="نعم، حذف"
        cancelLabel="تراجع"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
