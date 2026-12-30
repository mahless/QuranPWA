import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { 
  ChevronRight, 
  CheckCircle2,
  RefreshCw,
  Heart
} from 'lucide-react';
import { useWirdStore } from '../store/useWirdStore';
import {
  getNextWirdRange,
  getStreakStation,
  STATIONS,
  WIRD_PORTION_OPTIONS,
  getWirdPortionOption
} from '../utils/wirdUtils';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';

export default function QuranWird() {
  const navigate = useNavigate();
  const { settings, progress, setSettings, resetKhatmah } = useWirdStore();
  const [showResetModal, setShowResetModal] = useState(false);
  const [showCompletionOverlay, setShowCompletionOverlay] = useState(() => progress.isCompleted);
  const [isResetting, setIsResetting] = useState(false);

  useEffect(() => {
    setShowCompletionOverlay(progress.isCompleted);
  }, [progress.isCompleted]);

  useModalBackHandler(showResetModal, () => setShowResetModal(false), 'wird_reset');
  useScrollLock(showResetModal);
  useModalBackHandler(showCompletionOverlay, () => setShowCompletionOverlay(false), 'wird_completed');
  useScrollLock(showCompletionOverlay);

  const handleResetKhatmah = () => {
    if (isResetting) return;
    setIsResetting(true);
    resetKhatmah();
    setShowResetModal(false);
    setShowCompletionOverlay(false);
    window.setTimeout(() => setIsResetting(false), 300);
  };

  const activePortion = getWirdPortionOption(settings.value);
  const effectiveSettings =
    settings.mode === 'juz' && settings.value === activePortion.value
      ? settings
      : { ...settings, mode: 'juz' as const, value: activePortion.value };

  useEffect(() => {
    if (settings.mode !== 'juz' || settings.value !== activePortion.value) {
      setSettings({ mode: 'juz', value: activePortion.value });
    }
  }, [settings.mode, settings.value, activePortion.value, setSettings]);

  const todayWird = getNextWirdRange(progress.lastVerse, effectiveSettings);
  const station = getStreakStation(progress.streak);


  const handleStartReading = () => {
    // Navigate to SurahDetails with the full range
    navigate(`/surahs/${todayWird.startSurah}?startAyah=${todayWird.startAyah}&endSurah=${todayWird.endSurah}&endAyah=${todayWird.endAyah}&wird=true`);
  };

  return (
    <div className="pb-28 pt-28 px-2 max-w-2xl mx-auto">
      <div className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5">
        <header className="glass rounded-2xl px-2.5 py-4 flex items-center justify-between gap-2 max-w-2xl mx-auto card-shadow overflow-hidden">
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-black text-black dark:text-slate-100 truncate">الورد اليومي</h1>
            <p className="text-xs text-black/60 dark:text-slate-400 font-medium truncate">خطتك لختم القرآن الكريم</p>
          </div>
          <OfflineHeaderButton />
        </header>
      </div>

      <div className="space-y-4">
        {/* Streak Station UI */}
        <div className="glass p-4 rounded-3xl card-shadow flex flex-col gap-3 overflow-hidden">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center text-3xl shrink-0 drop-shadow-sm">
              {station.emoji}
            </div>
            <div className="flex-1 min-w-0 flex items-center flex-wrap gap-2">
              <h4 className="text-lg font-black text-amber-600 dark:text-amber-400 leading-none">
                {station.name}
              </h4>
              
              <div className="flex-grow" />
              
              {progress.graceChances > 0 ? (
                <div className="flex items-center gap-1 px-2 py-1 bg-rose-100 dark:bg-rose-500/10 text-rose-500 dark:text-rose-400 rounded-lg text-[10px] font-black leading-none">
                  <Heart size={10} className="fill-current" />
                  <span>1</span>
                </div>
              ) : (
                <div className="flex items-center gap-1 px-2 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-lg text-[10px] font-black leading-none">
                  <Heart size={10} className="opacity-50" />
                  <span>اقرأ {3 - (progress.graceRecovery || 0)} أيام</span>
                </div>
              )}
            </div>
          </div>

          {!station.isMaxLevel && (
            <div className="mt-1 w-full pt-1 px-2">
              <div className="flex justify-start text-[10px] font-black text-slate-400 mb-3">
                <span>باقي {station.daysRemaining} يوم للمحطة القادمة</span>
              </div>
              <div className="relative flex items-center justify-between w-full">
                {/* Background Line */}
                <div className="absolute left-0 right-0 h-1 bg-slate-100 dark:bg-slate-800 rounded-full top-1/2 -translate-y-1/2" />
                
                {/* Fill Line */}
                <div 
                  className="absolute right-0 h-1 bg-amber-400 dark:bg-amber-500 rounded-full top-1/2 -translate-y-1/2 transition-all duration-1000"
                  style={{ width: `${Math.min(100, (progress.streak / STATIONS[STATIONS.length - 1].days) * 100)}%` }}
                />

                {/* Stations Dots */}
                {STATIONS.map((s, idx) => {
                  const isPassed = progress.streak >= s.days;
                  const isCurrent = s.days === station.days;
                  return (
                    <div key={idx} className="relative flex items-center justify-center z-10" title={s.name}>
                      {isCurrent && (
                        <span
                          aria-hidden="true"
                          className="station-halo-pulse absolute w-4 h-4 rounded-full bg-amber-400/75 dark:bg-amber-400/65 pointer-events-none"
                        />
                      )}
                      <div
                        className={`rounded-full ${
                          isCurrent
                            ? 'station-dot-breathe relative w-4 h-4 bg-amber-500 border-2 border-white dark:border-slate-900 shadow-[0_0_12px_rgba(245,158,11,0.55)] flex items-center justify-center text-[8px]'
                            : isPassed
                              ? 'transition-all duration-500 w-2.5 h-2.5 bg-amber-400 border border-amber-400'
                              : 'transition-all duration-500 w-2 h-2 bg-slate-200 dark:bg-slate-700 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {isCurrent && <span className="absolute -top-4 text-xs">{s.emoji}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Khatmah Settings - Always visible */}
        <div className="glass p-3 rounded-3xl card-shadow bg-primary/5 dark:bg-emerald-500/5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-lg font-black text-primary dark:text-emerald-400">كمية الورد اليومي</h3>
            <button
              onClick={() => setShowResetModal(true)}
              className="flex items-center gap-2 text-rose-500 font-bold text-xs active:opacity-80 transition-opacity"
            >
              <RefreshCw size={14} />
              إعادة تعيين
            </button>
          </div>
          
          <div className="space-y-4">
            <div>
              <div className="grid grid-cols-2 gap-3">
                {WIRD_PORTION_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => setSettings({ mode: option.mode, value: option.value })}
                    className={`px-3 py-2.5 rounded-2xl transition-all font-black text-sm border flex items-center justify-center gap-2 ${
                      activePortion.value === option.value
                      ? 'bg-primary/20 text-primary border-primary dark:bg-emerald-500/20 dark:text-emerald-400 dark:border-emerald-500 shadow-lg shadow-primary/5' 
                      : 'bg-primary/5 text-slate-400 border-transparent dark:bg-white/5 dark:text-slate-500'
                    }`}
                  >
                    {activePortion.value === option.value && (
                      <CheckCircle2 size={16} className="text-primary dark:text-emerald-400" />
                    )}
                    {option.label}
                  </button>
                ))}
              </div>
              
              {/* Estimated time & Khatmah duration display */}
              <motion.div 
                key={activePortion.value}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-2.5 flex items-center justify-center gap-2 text-primary/70 dark:text-emerald-400/75"
              >
                <span className="text-[11px] font-bold leading-relaxed text-center">
                  {activePortion.estimatedMinutesText} ({activePortion.khatmahDurationText})
                </span>
              </motion.div>
            </div>
          </div>
        </div>

        <motion.button
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={handleStartReading}
          className="w-full py-4 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-2xl text-lg font-black active:scale-[0.98] transition-all flex items-center justify-center gap-2 border border-primary/20 dark:border-emerald-500/20 shadow-xl shadow-primary/10 dark:shadow-emerald-500/20"
        >
          ابدأ قراءة الآن
          <ChevronRight size={20} className="rotate-180" />
        </motion.button>

        {/* Congratulations Screen (Overlay) */}
        <AnimatePresence>
          {showCompletionOverlay && progress.isCompleted && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="تهنئة إتمام ختم القرآن"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              className="fixed inset-0 z-[120] bg-white dark:bg-slate-900 flex flex-col items-center justify-center p-8 text-center pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] overflow-y-auto"
            >
              <h1 className="text-4xl font-black mb-4 text-black dark:text-white">مبارك!</h1>
              <p className="text-base text-slate-600 dark:text-slate-300 mb-6 font-bold">
                لقد أتممت ختم القرآن الكريم بنجاح. جعل الله ذلك في ميزان حسناتك.
              </p>
              <div className="bg-emerald-500/10 p-6 rounded-3xl mb-8 border border-emerald-500/20 max-w-md mx-auto relative overflow-hidden">
                <div className="text-xs font-black text-emerald-600 dark:text-emerald-400 mb-3 bg-emerald-500/20 inline-block px-3 py-1 rounded-full">دعاء ختم القرآن</div>
                <p className="text-base sm:text-lg font-sans font-bold text-emerald-800 dark:text-emerald-300 leading-loose text-center">
                  "اللَّهُمَّ ارْحَمْنِي بالقُرْآنِ وَاجْعَلْهُ لِي إِمَاماً وَنُوراً وَهُدًى وَرَحْمَةً، اللَّهُمَّ ذَكِّرْنِي مِنْهُ مَا نَسِيتُ وَعَلِّمْنِي مِنْهُ مَا جَهِلْتُ وَارْزُقْنِي تِلاَوَتَهُ آنَاءَ اللَّيْلِ وَأَطْرَافَ النَّهَارِ وَاجْعَلْهُ لِي حُجَّةً يَا رَبَّ العَالَمِينَ"
                </p>
              </div>
              <div className="w-full max-w-sm space-y-2.5 mx-auto">
                <button
                  type="button"
                  onClick={handleResetKhatmah}
                  disabled={isResetting}
                  className="w-full py-4 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-2xl text-lg font-black active:scale-[0.98] transition-all flex items-center justify-center gap-2 border border-primary/20 dark:border-emerald-500/20 shadow-xl shadow-primary/10 dark:shadow-emerald-500/20 disabled:opacity-50"
                >
                  {isResetting ? 'جارٍ الإعادة...' : 'ابدأ ختمة جديدة'}
                  <RefreshCw size={20} className={isResetting ? 'animate-spin' : ''} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCompletionOverlay(false)}
                  className="w-full py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-sm font-bold active:scale-[0.98] transition-all"
                >
                  العودة إلى ملخص الختمة
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Reset Confirmation Modal */}
        <AnimatePresence>
          {showResetModal && (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={() => setShowResetModal(false)}
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 20 }}
                className="relative glass p-8 rounded-[32px] card-shadow max-w-sm w-full text-center overflow-hidden safe-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="w-16 h-16 bg-rose-100 dark:bg-rose-500/20 text-rose-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
                  <RefreshCw size={32} />
                </div>
                <h3 className="text-xl font-bold mb-2">إعادة تعيين الختمة؟</h3>
                <p className="text-slate-500 dark:text-slate-400 mb-8 text-sm leading-relaxed">
                  هل أنت متأكد من رغبتك في البدء من جديد؟ سيتم حذف كافة التقدم الحالي المسجل في هذه الختمة.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowResetModal(false)}
                    className="flex-1 py-4 rounded-2xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-600 dark:text-slate-300 active:scale-95 transition-all text-sm"
                  >
                    تراجع
                  </button>
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={handleResetKhatmah}
                    className="flex-1 py-4 rounded-2xl bg-rose-500 text-white font-bold shadow-lg shadow-rose-500/20 active:scale-95 transition-all text-sm disabled:opacity-50"
                  >
                    {isResetting ? 'جارٍ الإعادة...' : 'نعم، إعادة تعيين'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
