import React, { useState } from 'react';
import { ArrowRight, BookOpen, Sparkles, Scale, ShieldCheck, ScrollText, Lightbulb } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { goToHomeRoot } from '../utils/backNavigationGuard';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import LibrarySourcesModal from '../components/LibrarySourcesModal';

export default function Library() {
  const navigate = useNavigate();
  const [isSourcesModalOpen, setIsSourcesModalOpen] = useState(false);

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <Link 
            to="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) {
                e.preventDefault();
                goToHomeRoot(navigate, '/library');
              }
            }}
            aria-label="العودة للرئيسية"
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
          >
            <ArrowRight size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-white truncate">المكتبة</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium truncate">
              من أصح المصادر
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <OfflineHeaderButton />
            <button
              type="button"
              onClick={() => setIsSourcesModalOpen(true)}
              aria-label="مصادر وموثوقية المحتوى"
              title="مصادر وموثوقية المحتوى"
              data-testid="library-sources-btn"
              className="w-10 h-10 rounded-full bg-amber-500/15 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 flex items-center justify-center active:scale-95 transition-all shrink-0"
            >
              <Lightbulb size={19} />
            </button>
          </div>
        </header>
      </div>

      <div className="space-y-4 overflow-x-clip">
        {/* Card: قصص القرآن */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           whileHover={{ scale: 1.02 }}
           whileTap={{ scale: 0.98 }}
        >
          <Link
            to="/stories"
            className="block glass p-3 rounded-2xl card-shadow active:border-amber-500/30 dark:active:border-amber-500/30 transition-all border border-transparent"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400 active:bg-amber-500 active:text-white transition-colors flex-shrink-0">
                  <ScrollText size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-black dark:text-slate-100 mb-1 active:text-amber-500 transition-colors truncate">قصص القرآن</h3>
                  <p className="text-xs text-black/60 dark:text-slate-400 truncate">
                    عبر وقصص من كتاب الله
                  </p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-slate-400 active:bg-amber-500 active:text-white transition-all rotate-180 flex-shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </Link>
        </motion.div>

        {/* Card: خاتم الرسل سيدنا محمد ﷺ */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.1 }}
           whileHover={{ scale: 1.02 }}
           whileTap={{ scale: 0.98 }}
        >
          <Link
            to="/library/prophet-muhammad"
            className="block glass p-3 rounded-2xl card-shadow active:border-indigo-500/30 dark:active:border-indigo-500/30 transition-all border border-transparent"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400 active:bg-indigo-500 active:text-white transition-colors flex-shrink-0 overflow-hidden shadow-inner">
                  <img src="/icons/hadith_icon.png" alt="Prophet Muhammad Icon" className="w-8 h-8 object-contain drop-shadow-sm" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-black dark:text-slate-100 mb-1 active:text-indigo-500 transition-colors truncate">حياة سيدنا محمد ﷺ</h3>
                  <p className="text-xs text-black/60 dark:text-slate-400 truncate">
                    سيرة عطرة ومواقف خالدة
                  </p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-slate-400 active:bg-indigo-500 active:text-white transition-all rotate-180 flex-shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </Link>
        </motion.div>

        {/* Card: أفضل الذكر */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.2 }}
           whileHover={{ scale: 1.02 }}
           whileTap={{ scale: 0.98 }}
        >
          <Link
            to="/library/best-dhikr"
            className="block glass p-3 rounded-2xl card-shadow active:border-emerald-500/30 dark:active:border-emerald-500/30 transition-all border border-transparent"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 active:bg-emerald-500 active:text-white transition-colors flex-shrink-0">
                  <Sparkles size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-black dark:text-slate-100 mb-1 active:text-emerald-500 transition-colors truncate">أفضل الأذكار</h3>
                  <p className="text-xs text-black/60 dark:text-slate-400 truncate">
                    موسوعة الأذكار الشاملة واليومية
                  </p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-slate-400 active:bg-emerald-500 active:text-white transition-all rotate-180 flex-shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </Link>
        </motion.div>

        {/* Card: الرقية الشرعية */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.25 }}
           whileHover={{ scale: 1.02 }}
           whileTap={{ scale: 0.98 }}
        >
          <Link
            to="/library/ruqyah"
            className="block glass p-3 rounded-2xl card-shadow active:border-emerald-500/30 dark:active:border-emerald-500/30 transition-all border border-transparent"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 active:bg-emerald-500 active:text-white transition-colors flex-shrink-0">
                  <ShieldCheck size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-black dark:text-slate-100 mb-1 active:text-emerald-500 transition-colors truncate">الرقية الشرعية</h3>
                  <p className="text-xs text-black/60 dark:text-slate-400 truncate">
                    تحصين من القرآن والسنة الصحيحة
                  </p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-slate-400 active:bg-emerald-500 active:text-white transition-all rotate-180 flex-shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </Link>
        </motion.div>

        {/* Card: تفاسير بعض الأيات */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.3 }}
           whileHover={{ scale: 1.02 }}
           whileTap={{ scale: 0.98 }}
        >
          <Link
            to="/library/static-tafsirs"
            className="block glass p-3 rounded-2xl card-shadow active:border-orange-500/30 dark:active:border-orange-500/30 transition-all border border-transparent"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center text-orange-600 dark:text-orange-400 active:bg-orange-500 active:text-white transition-colors flex-shrink-0">
                  <BookOpen size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-black dark:text-slate-100 mb-1 active:text-orange-500 transition-colors truncate">تفاسير بعض الآيات</h3>
                  <p className="text-xs text-black/60 dark:text-slate-400 truncate">
                    محتوى "آية اليوم" كامل
                  </p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-slate-400 active:bg-orange-500 active:text-white transition-all rotate-180 flex-shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </Link>
        </motion.div>

        {/* Card: الأحكام القرآنية */}
        <motion.div
           initial={{ opacity: 0, y: 20 }}
           animate={{ opacity: 1, y: 0 }}
           transition={{ delay: 0.4 }}
           whileHover={{ scale: 1.02 }}
           whileTap={{ scale: 0.98 }}
        >
          <Link
            to="/rulings"
            className="block glass p-3 rounded-2xl card-shadow active:border-blue-500/30 dark:active:border-blue-500/30 transition-all border border-transparent"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 active:bg-blue-500 active:text-white transition-colors flex-shrink-0">
                  <Scale size={20} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-black text-black dark:text-slate-100 mb-1 active:text-blue-500 transition-colors truncate">الأحكام القرآنية</h3>
                  <p className="text-xs text-black/60 dark:text-slate-400 truncate">
                    تشريعات وأحكام من آيات الذكر
                  </p>
                </div>
              </div>
              <div className="w-8 h-8 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-slate-400 active:bg-blue-500 active:text-white transition-all rotate-180 flex-shrink-0">
                <ArrowRight size={18} />
              </div>
            </div>
          </Link>
        </motion.div>
      </div>

      <LibrarySourcesModal
        isOpen={isSourcesModalOpen}
        onClose={() => setIsSourcesModalOpen(false)}
      />
    </div>
  );
}
