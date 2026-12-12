import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Clock, BookOpen, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import StoryCard from '../components/StoryCard';
import storiesData from '../data/stories.json';
import { Story } from '../types/quran';
import { useStore } from '../store/useStore';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';

export default function Stories() {
  const navigate = useNavigate();
  const [isTimeline, setIsTimeline] = useState(false);
  const [activeTab, setActiveTab] = useState<'main' | 'sub'>('main');
  const { theme } = useStore();
  const [displayLimit, setDisplayLimit] = useState(15);

  // Reset scroll to top when tab or sort changes
  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab, isTimeline]);

  const filteredStories = useMemo(() => {
    const stories = (storiesData as Story[]).filter(s => {
      if (activeTab === 'sub') return s.category === 'sub';
      return s.category !== 'sub'; // Default to main if category is missing or 'main'
    });

    const sorted = isTimeline
      ? [...stories].sort((a, b) => (a.timelineOrder || 0) - (b.timelineOrder || 0))
      : [...stories].sort((a, b) => (a.educationOrder || 0) - (b.educationOrder || 0));
    
    return sorted.slice(0, displayLimit);
  }, [isTimeline, activeTab, displayLimit]);

  const hasMore = useMemo(() => {
    const totalCount = (storiesData as Story[]).filter(s => {
      if (activeTab === 'sub') return s.category === 'sub';
      return s.category !== 'sub';
    }).length;
    return displayLimit < totalCount;
  }, [activeTab, displayLimit]);

  const resetLimit = () => setDisplayLimit(15);

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex flex-col gap-4 max-w-2xl mx-auto card-shadow overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="رجوع"
                className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
              >
                <ArrowRight size={20} />
              </button>
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-black text-black dark:text-slate-100 truncate">قصص القرآن</h1>
                <p className="text-xs text-black/60 dark:text-slate-400 font-medium truncate">عبر وقصص من كتاب الله</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex p-1 bg-black/5 dark:bg-white/5 rounded-xl shrink-0">
                <button
                  onClick={() => { setIsTimeline(false); resetLimit(); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    !isTimeline
                      ? 'bg-white dark:bg-slate-800 text-primary shadow-sm border border-emerald-500/30'
                      : 'text-black/40 dark:text-slate-500 hover:text-black/60 dark:hover:text-slate-300'
                  }`}
                >
                  <BookOpen size={14} />
                  <span className="hidden sm:inline">ترتيب </span>تعليمي
                </button>
                <button
                  onClick={() => { setIsTimeline(true); resetLimit(); }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                    isTimeline
                      ? 'bg-white dark:bg-slate-800 text-primary shadow-sm border border-emerald-500/30'
                      : 'text-black/40 dark:text-slate-500 hover:text-black/60 dark:hover:text-slate-300'
                  }`}
                >
                  <Clock size={14} />
                  <span className="hidden sm:inline">تسلسل </span>زمني
                </button>
              </div>
              <OfflineHeaderButton />
            </div>
          </div>

          <div className="flex p-1 bg-black/5 dark:bg-white/5 rounded-xl border border-transparent">
            <button
              onClick={() => { setActiveTab('main'); resetLimit(); }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'main'
                  ? 'bg-white dark:bg-slate-800 text-primary shadow-sm border border-emerald-500/30'
                  : 'text-black/40 dark:text-slate-500 active:text-black/60 dark:active:text-slate-300 border border-transparent'
              }`}
            >
              قصص الأنبياء
            </button>
            <button
              onClick={() => { setActiveTab('sub'); resetLimit(); }}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'sub'
                  ? 'bg-white dark:bg-slate-800 text-primary shadow-sm border border-emerald-500/30'
                  : 'text-black/40 dark:text-slate-500 active:text-black/60 dark:active:text-slate-300 border border-transparent'
              }`}
            >
              قصص فرعيه
            </button>
          </div>
        </header>
      </div>

      <div className="grid grid-cols-1 gap-6 mt-20">
        {filteredStories.map((story, index) => (
          <StoryCard key={story.id} story={story} index={index} />
        ))}
      </div>

      {hasMore && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={() => setDisplayLimit(prev => prev + 15)}
            className="px-8 py-4 bg-primary text-white rounded-2xl font-black shadow-lg shadow-primary/20 active:scale-95 transition-all text-lg"
          >
            عرض المزيد من القصص ✨
          </button>
        </div>
      )}
    </div>
  );
}
