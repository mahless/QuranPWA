import React from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { useWirdStore } from '../store/useWirdStore';
import { TOTAL_VERSES, getStreakStation, isWirdCompletedToday } from '../utils/wirdUtils';

interface QuranWirdCardProps {
  currentDate?: Date;
}

export default function QuranWirdCard({ currentDate }: QuranWirdCardProps) {
  const { progress } = useWirdStore();

  const percentage = (progress.completedVerses / TOTAL_VERSES) * 100;
  const station = getStreakStation(progress.streak);
  const completedToday = isWirdCompletedToday(
    progress.lastCompletedDate,
    progress.completedVerses,
    currentDate
  );

  return (
    <div className="relative mb-6 rounded-2xl">
      {/* Outward glowing green gradient aura */}
      <div
        aria-hidden="true"
        className="wird-conic-glow pointer-events-none absolute -inset-[2px] rounded-[18px] opacity-65 dark:opacity-80 blur-[9px]"
      />

      {/* Exact 0.5px animated light-to-dark green border frame */}
      <div className="wird-conic-border relative z-10 p-[0.5px] rounded-2xl">
        {/* Opaque backing matches page background so glow stays outward-only and glass stays crisp */}
        <div className="rounded-[15.5px] bg-[#FDFBF7] dark:bg-[#0f172a]">
          <Link
            to="/wird"
            className="block glass p-3 rounded-[15.5px] !border-0 card-shadow active:bg-white dark:active:bg-slate-800/50 transition-all relative overflow-hidden"
          >
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <div>
              <h3 className="text-lg font-bold text-black dark:text-slate-100">الورد اليومي</h3>
              <div className="flex items-center gap-1.5 mt-0.5">
                {completedToday ? (
                  <>
                    <p className="text-xs text-black/60 dark:text-slate-400 font-medium">
                      تم قراءة الورد اليومي
                    </p>
                    <span
                      className="w-4 h-4 rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 border border-emerald-500/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <Check size={10} strokeWidth={3} />
                    </span>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-black/60 dark:text-slate-400 font-medium">
                      لم تقرأ وردك اليومي
                    </p>
                    <span
                      className="w-4 h-4 rounded-full bg-rose-500/15 dark:bg-rose-500/20 border border-rose-500/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0"
                      aria-hidden="true"
                    >
                      <X size={10} strokeWidth={3} />
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          {progress.streak > 0 && (
            <div className="flex flex-col items-end gap-1">
              <div className="flex items-center gap-1.5 px-3 py-1 bg-amber-100 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full text-xs font-bold">
                <span className="text-sm">{station.emoji}</span>
                <span>{progress.streak} يوم استمرار</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <div className="flex-1 min-w-0">
            <div className="flex justify-between gap-2 text-xs font-black mb-1.5 tracking-tight">
              <span className="text-primary dark:text-emerald-400 whitespace-nowrap">{Math.round(percentage)}% من القرآن</span>
              <span className="text-black/40 dark:text-slate-500 whitespace-nowrap">{progress.completedVerses} / {TOTAL_VERSES} آية</span>
            </div>
            <div className="h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${percentage}%` }}
                className="h-full rounded-full bg-primary dark:bg-emerald-500 shadow-[0_0_10px_rgba(20,184,166,0.8)] dark:shadow-[0_0_10px_rgba(16,185,129,0.8)]"
                transition={{ duration: 1, ease: "easeOut" }}
              />
            </div>
          </div>
          <div className="relative shrink-0 active:scale-95 transition-transform">
            <span
              aria-hidden="true"
              className="wird-cta-halo pointer-events-none absolute inset-0 rounded-full bg-primary/35 dark:bg-emerald-400/35"
            />
            <div className="wird-cta-breathe relative px-5 py-2.5 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-full text-xs font-black whitespace-nowrap transition-colors border border-primary/20 dark:border-emerald-500/20">
              ابدأ الآن
            </div>
          </div>
        </div>
      </div>

          </Link>
        </div>
      </div>
    </div>
  );
}
