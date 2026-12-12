import React, { useEffect, useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import RulingCard from '../components/RulingCard';
import rulingsData from '../data/rulings.json';
import { Ruling } from '../types/quran';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';

export default function Rulings() {
  const [searchParams] = useSearchParams();
  const focusedId = useMemo(() => searchParams.get('id'), [searchParams]);

  useEffect(() => {
    if (!focusedId) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`ruling-${focusedId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [focusedId]);

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto min-h-screen">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center gap-3 max-w-2xl mx-auto card-shadow overflow-hidden">
          <Link
            to="/library"
            className="w-10 h-10 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center text-black dark:text-white active:bg-black/10 dark:active:bg-white/10 transition-colors shrink-0"
            aria-label="الرجوع إلى المكتبة"
          >
            <ArrowRight size={20} />
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-slate-100 leading-none truncate">الأحكام القرآنية</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium mt-1 truncate">تشريعات وأحكام من آيات الذكر</p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      <div className="grid grid-cols-1 gap-6 mt-4 overflow-x-clip">
        {(rulingsData as Ruling[]).map((ruling, index) => (
          <div
            key={ruling.id}
            id={`ruling-${ruling.id}`}
            className={focusedId === ruling.id ? 'rounded-3xl ring-2 ring-primary/50 dark:ring-emerald-400/50' : ''}
          >
            <RulingCard ruling={ruling as Ruling} index={index} />
          </div>
        ))}
      </div>
    </div>
  );
}
