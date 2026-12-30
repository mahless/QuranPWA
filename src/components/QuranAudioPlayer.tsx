import React, { useEffect, useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Headphones,
  LocateFixed,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import surahsData from '../data/surahs.json';
import { useStore } from '../store/useStore';
import { useAudioStore } from '../store/useAudioStore';
import { useReadingDockStore } from '../store/useReadingDockStore';
import { quranAudioController } from '../services/quranAudioController';
import { formatAudioTime, getReciterById } from '../utils/quranAudioUtils';

interface SurahMeta {
  number: number;
  name: string;
}

const surahsList = surahsData as SurahMeta[];
const AUTO_COLLAPSE_DELAY_MS = 5000;
const RING_RADIUS = 19;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export default function QuranAudioPlayer() {
  const modalCount = useStore((state) => state.modalCount);
  const readingControls = useReadingDockStore((state) => state.controls);
  const {
    isOpen,
    isPlaying,
    isLoading,
    error,
    currentSurahId,
    currentAyah,
    currentTime,
    duration,
    reciterId,
    followRecitation,
    playbackRate,
    repeatMode,
    sleepTimerMode,
    isPlayingFromOfflineCache,
    isReciterModalOpen,
    isOptionsModalOpen,
    isPlayerCollapsed,
    setFollowRecitation,
    setReciterModalOpen,
    setOptionsModalOpen,
    setPlayerCollapsed,
  } = useAudioStore();

  const manualExpandRef = useRef(false);
  const autoCollapseTimerRef = useRef<number | null>(null);
  const lastSurahIdRef = useRef<number | null>(null);

  const clearAutoCollapseTimer = () => {
    if (autoCollapseTimerRef.current !== null) {
      window.clearTimeout(autoCollapseTimerRef.current);
      autoCollapseTimerRef.current = null;
    }
  };

  // Reset manual expand lock when switching to a new surah
  useEffect(() => {
    if (currentSurahId !== lastSurahIdRef.current) {
      lastSurahIdRef.current = currentSurahId;
      manualExpandRef.current = false;
    }
  }, [currentSurahId]);

  // Auto-collapse player into compact capsule 5 seconds after playback begins
  useEffect(() => {
    clearAutoCollapseTimer();
    const shouldSchedule =
      isOpen &&
      isPlaying &&
      !isPlayerCollapsed &&
      !manualExpandRef.current &&
      !isReciterModalOpen &&
      !isOptionsModalOpen &&
      !error;

    if (!shouldSchedule) return;

    autoCollapseTimerRef.current = window.setTimeout(() => {
      autoCollapseTimerRef.current = null;
      const latest = useAudioStore.getState();
      if (
        latest.isOpen &&
        latest.isPlaying &&
        !latest.isReciterModalOpen &&
        !latest.isOptionsModalOpen &&
        !latest.error
      ) {
        latest.setPlayerCollapsed(true);
      }
    }, AUTO_COLLAPSE_DELAY_MS);

    return clearAutoCollapseTimer;
  }, [
    isOpen,
    isPlaying,
    isPlayerCollapsed,
    isReciterModalOpen,
    isOptionsModalOpen,
    error,
    currentSurahId,
  ]);

  const handleManualExpand = () => {
    manualExpandRef.current = true;
    clearAutoCollapseTimer();
    setPlayerCollapsed(false);
  };

  const handleManualCollapse = () => {
    manualExpandRef.current = false;
    clearAutoCollapseTimer();
    setPlayerCollapsed(true);
  };

  const handlePlayerInteraction = () => {
    // Pause auto-collapse if user touches/interacts with controls
    if (!isPlayerCollapsed && autoCollapseTimerRef.current !== null) {
      manualExpandRef.current = true;
      clearAutoCollapseTimer();
    }
  };

  const hasActiveOption =
    playbackRate !== 1 || repeatMode !== 'none' || sleepTimerMode !== 'off';

  const reciter = useMemo(() => getReciterById(reciterId), [reciterId]);
  const surah = useMemo(
    () => (currentSurahId ? surahsList.find((s) => s.number === currentSurahId) : undefined),
    [currentSurahId]
  );

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressPct / 100);
  const isAudioVisible = isOpen && currentSurahId !== null;
  const showDock = modalCount === 0 && (isAudioVisible || Boolean(readingControls));
  const showCollapsed = isAudioVisible && isPlayerCollapsed && !error;

  const ayahLabel =
    currentAyah === 0
      ? 'البسملة'
      : currentAyah !== null && currentAyah > 0
        ? `آية ${currentAyah}`
        : null;

  const renderReadingPill = (showAudioButton: boolean) => {
    if (!readingControls) return null;
    const {
      isAutoScrolling,
      scrollSpeed,
      speedLabel,
      onToggleAutoScroll,
      onCycleSpeed,
      onToggleAudio,
    } = readingControls;

    return (
      <motion.div
        layout
        key="reading-controls-pill"
        data-testid="reading-controls-pill"
        initial={{ opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.96 }}
        transition={{ type: 'spring', damping: 28, stiffness: 320 }}
        className="glass h-[52px] px-1.5 rounded-full shadow-2xl flex items-center gap-1 pointer-events-auto border border-white/20 dark:border-white/10 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl ring-1 ring-black/5 dark:ring-white/10 shrink-0"
      >
        {showAudioButton && (
          <>
            <button
              type="button"
              onClick={onToggleAudio}
              aria-label="الاستماع لتلاوة السورة"
              title="الاستماع لتلاوة السورة"
              className="h-9 px-3 rounded-full bg-primary dark:bg-emerald-500 text-white shadow-lg shadow-primary/25 dark:shadow-emerald-500/25 flex items-center justify-center gap-1.5 text-xs font-bold active:scale-90 transition-all whitespace-nowrap shrink-0"
            >
              <Headphones size={15} />
              <span>تلاوة</span>
            </button>
            <div className="h-6 w-[1px] bg-black/5 dark:bg-white/10 mx-0.5 shrink-0" />
          </>
        )}

        <button
          type="button"
          onClick={onToggleAutoScroll}
          aria-label={isAutoScrolling ? 'إيقاف التمرير التلقائي' : 'تشغيل التمرير التلقائي'}
          aria-pressed={isAutoScrolling}
          className={`h-9 px-3 rounded-full flex items-center justify-center text-xs font-black whitespace-nowrap shrink-0 transition-all active:scale-95 ${
            isAutoScrolling
              ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/30'
              : 'bg-black/5 dark:bg-white/10 text-slate-700 dark:text-slate-200'
          }`}
        >
          {isAutoScrolling ? 'إيقاف التمرير' : 'تمرير'}
        </button>

        <div className="h-6 w-[1px] bg-black/5 dark:bg-white/10 mx-0.5 shrink-0" />

        <button
          type="button"
          onClick={onCycleSpeed}
          className="h-9 px-2.5 rounded-full bg-black/5 dark:bg-white/5 text-slate-700 dark:text-slate-300 font-bold text-sm active:bg-black/10 dark:active:bg-white/10 transition-colors flex items-center gap-1.5 min-w-[48px] shrink-0 justify-center"
          title={`سرعة التمرير: ${speedLabel}`}
          aria-label={`سرعة التمرير: ${speedLabel}`}
        >
          <div className="flex items-end gap-[2px] h-3.5">
            <div className={`w-[3px] rounded-full transition-all ${scrollSpeed >= 5 ? 'bg-primary dark:bg-emerald-400 h-1.5' : 'bg-slate-300 dark:bg-slate-600 h-1'}`} />
            <div className={`w-[3px] rounded-full transition-all ${scrollSpeed >= 10 ? 'bg-primary dark:bg-emerald-400 h-2' : 'bg-slate-300 dark:bg-slate-600 h-1'}`} />
            <div className={`w-[3px] rounded-full transition-all ${scrollSpeed >= 15 ? 'bg-primary dark:bg-emerald-400 h-2.5' : 'bg-slate-300 dark:bg-slate-600 h-1'}`} />
            <div className={`w-[3px] rounded-full transition-all ${scrollSpeed >= 20 ? 'bg-primary dark:bg-emerald-400 h-3.5' : 'bg-slate-300 dark:bg-slate-600 h-1'}`} />
          </div>
          <Zap size={10} className={isAutoScrolling ? 'text-amber-500 animate-pulse' : 'opacity-30'} />
        </button>
      </motion.div>
    );
  };

  return (
    <AnimatePresence>
      {showDock && (
        <motion.div
          data-testid="bottom-reading-dock"
          data-layout={
            !isAudioVisible ? 'controls-only' : showCollapsed ? 'side-by-side' : 'stacked'
          }
          initial={{ opacity: 0, y: 60 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 60 }}
          transition={{ type: 'spring', damping: 28, stiffness: 280 }}
          className="fixed bottom-[calc(5.7rem+env(safe-area-inset-bottom))] left-0 right-0 z-[55] px-2 flex justify-center pointer-events-none"
        >
          <div
            className={`flex items-center justify-center gap-2 ${
              isAudioVisible && !showCollapsed
                ? 'flex-col-reverse w-full max-w-md'
                : 'flex-row flex-nowrap max-w-full'
            }`}
          >
            {/* Audio Player (first in DOM so in RTL it sits on the RIGHT when side-by-side, and on the BOTTOM when stacked via flex-col-reverse) */}
            {isAudioVisible && (
              <motion.div
                layout
                role="region"
                aria-label="مشغل التلاوة الصوتية"
                data-testid="quran-audio-player"
                data-collapsed={showCollapsed ? 'true' : 'false'}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                className={`pointer-events-auto ${showCollapsed ? 'w-auto shrink-0' : 'w-full'}`}
              >
                {showCollapsed ? (
                  <motion.div
                    key="collapsed-capsule"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
                    className="glass h-[52px] rounded-full p-1 shadow-2xl border border-emerald-500/25 dark:border-emerald-400/25 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl flex items-center gap-1"
                  >
                    {/* Play / Pause button with delicate circular progress ring */}
                    <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
                      <svg
                        className="absolute inset-0 w-11 h-11 -rotate-90 pointer-events-none"
                        viewBox="0 0 44 44"
                        aria-hidden="true"
                      >
                        <circle
                          cx="22"
                          cy="22"
                          r={RING_RADIUS}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          className="text-emerald-500/15 dark:text-emerald-400/20"
                        />
                        <circle
                          cx="22"
                          cy="22"
                          r={RING_RADIUS}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeDasharray={RING_CIRCUMFERENCE}
                          strokeDashoffset={strokeDashoffset}
                          className="text-primary dark:text-emerald-400 transition-[stroke-dashoffset] duration-150"
                        />
                      </svg>
                      <button
                        type="button"
                        onClick={() => void quranAudioController.togglePlay()}
                        aria-label={isPlaying ? 'إيقاف التلاوة مؤقتاً' : 'تشغيل التلاوة'}
                        className="w-8 h-8 rounded-full bg-primary dark:bg-emerald-500 text-white shadow-sm flex items-center justify-center active:scale-90 transition-transform"
                      >
                        {isLoading ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : isPlaying ? (
                          <Pause size={15} fill="currentColor" />
                        ) : (
                          <Play size={15} fill="currentColor" className="mr-0.5" />
                        )}
                      </button>
                    </div>

                    {/* Expand button */}
                    <button
                      type="button"
                      onClick={handleManualExpand}
                      aria-label="توسيع شريط التلاوة"
                      title="توسيع شريط التلاوة"
                      className="w-8 h-8 rounded-full text-slate-600 dark:text-slate-300 bg-black/5 dark:bg-white/10 hover:text-primary dark:hover:text-emerald-400 flex items-center justify-center active:scale-90 transition-all"
                    >
                      <ChevronUp size={16} />
                    </button>

                    {/* Close button */}
                    <button
                      type="button"
                      onClick={() => quranAudioController.close()}
                      aria-label="إغلاق مشغل التلاوة"
                      title="إغلاق مشغل التلاوة"
                      className="w-8 h-8 rounded-full text-slate-400 dark:text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center active:scale-90 transition-all"
                    >
                      <X size={16} />
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="expanded-bar"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.2 }}
                    onPointerDown={handlePlayerInteraction}
                    className="glass rounded-2xl shadow-2xl border border-emerald-500/20 dark:border-emerald-400/20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl overflow-hidden"
                  >
                    {/* Progress bar */}
                    <div className="relative h-1 w-full bg-slate-200/70 dark:bg-slate-700/70 overflow-hidden">
                      <div
                        className="absolute inset-y-0 right-0 bg-primary/90 dark:bg-emerald-400 transition-[width] duration-150"
                        style={{ width: `${progressPct}%` }}
                      />
                      <input
                        type="range"
                        min={0}
                        max={duration > 0 ? duration : 100}
                        step={0.5}
                        value={duration > 0 ? Math.min(currentTime, duration) : 0}
                        disabled={duration <= 0}
                        aria-label="موضع التلاوة"
                        onChange={(e) => {
                          handlePlayerInteraction();
                          quranAudioController.seekToSeconds(Number(e.target.value));
                        }}
                        className="absolute inset-0 w-full h-4 -top-1.5 opacity-0 cursor-pointer disabled:cursor-default"
                      />
                    </div>

                    {error ? (
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-rose-600 dark:text-rose-400 leading-snug flex-1 min-w-0">
                          {error}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void quranAudioController.retry()}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-bold active:scale-95 transition-transform"
                          >
                            <RotateCcw size={13} />
                            <span>إعادة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => quranAudioController.close()}
                            aria-label="إغلاق مشغل التلاوة"
                            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center active:scale-95"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="px-2.5 py-2 flex items-center gap-1.5">
                        {/* Transport controls (RTL order: Prev on right, Play center, Next on left) */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void quranAudioController.prevAyah()}
                            aria-label="الآية السابقة"
                            className="w-7 h-7 rounded-full text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center active:scale-90 transition-all"
                          >
                            <SkipForward size={15} fill="currentColor" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void quranAudioController.togglePlay()}
                            aria-label={isPlaying ? 'إيقاف التلاوة مؤقتاً' : 'تشغيل التلاوة'}
                            className="w-9 h-9 rounded-full bg-primary dark:bg-emerald-500 text-white shadow-md shadow-primary/25 dark:shadow-emerald-500/25 flex items-center justify-center active:scale-90 transition-transform"
                          >
                            {isLoading ? (
                              <Loader2 size={17} className="animate-spin" />
                            ) : isPlaying ? (
                              <Pause size={17} fill="currentColor" />
                            ) : (
                              <Play size={17} fill="currentColor" className="mr-0.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void quranAudioController.nextAyah()}
                            aria-label="الآية التالية"
                            className="w-7 h-7 rounded-full text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center active:scale-90 transition-all"
                          >
                            <SkipBack size={15} fill="currentColor" />
                          </button>
                        </div>

                        {/* Surah & reciter info */}
                        <div className="flex-1 min-w-0 text-right">
                          <div className="flex items-center gap-1 min-w-0">
                            <Link
                              to={`/surahs/${currentSurahId}`}
                              className="text-base quran-name text-slate-900 dark:text-slate-100 truncate leading-none hover:text-primary dark:hover:text-emerald-400 transition-colors"
                            >
                              سورة {surah?.name ?? currentSurahId}
                            </Link>
                            {ayahLabel && (
                              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded-md shrink-0 leading-none">
                                {ayahLabel}
                              </span>
                            )}
                            {isPlayingFromOfflineCache && (
                              <span
                                title="تعمل بدون إنترنت"
                                aria-label="تعمل بدون إنترنت"
                                className="text-emerald-600 dark:text-emerald-400 shrink-0"
                              >
                                <CheckCircle2 size={12} />
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1.5 mt-1">
                            <button
                              type="button"
                              onClick={() => setReciterModalOpen(true)}
                              aria-label={`تغيير القارئ (الحالي: ${reciter.name})`}
                              className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-primary dark:hover:text-emerald-400 shrink-0 active:scale-95 transition-transform"
                            >
                              <span className="whitespace-nowrap">{reciter.shortName}</span>
                              <ChevronDown size={11} className="shrink-0 opacity-75" />
                            </button>
                            <span
                              className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums shrink-0 whitespace-nowrap"
                              dir="ltr"
                            >
                              <span>{formatAudioTime(currentTime)}</span>
                              <span className="hidden sm:inline"> / {formatAudioTime(duration)}</span>
                            </span>
                          </div>
                        </div>

                        {/* Options, Follow, Collapse & Close */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setOptionsModalOpen(true)}
                            aria-label="خيارات التلاوة"
                            title="السرعة والتكرار ومؤقت النوم والتحميل"
                            className={`relative w-7 h-7 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                              hasActiveOption
                                ? 'bg-emerald-500/15 text-primary dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10'
                            }`}
                          >
                            <SlidersHorizontal size={14} />
                            {hasActiveOption && (
                              <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-primary dark:bg-emerald-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setFollowRecitation(!followRecitation)}
                            aria-pressed={followRecitation}
                            aria-label={followRecitation ? 'إيقاف متابعة الآية تلقائياً' : 'تفعيل متابعة الآية تلقائياً'}
                            title={followRecitation ? 'متابعة الآية تلقائياً مفعّلة' : 'متابعة الآية تلقائياً متوقفة'}
                            className={`w-7 h-7 rounded-full flex items-center justify-center transition-all active:scale-90 ${
                              followRecitation
                                ? 'bg-emerald-500/15 text-primary dark:text-emerald-400'
                                : 'text-slate-400 dark:text-slate-500 hover:bg-black/5 dark:hover:bg-white/10'
                            }`}
                          >
                            <LocateFixed size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={handleManualCollapse}
                            aria-label="طي شريط التلاوة"
                            title="طي شريط التلاوة"
                            className="w-7 h-7 rounded-full text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center active:scale-90 transition-all"
                          >
                            <ChevronDown size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => quranAudioController.close()}
                            aria-label="إغلاق مشغل التلاوة"
                            className="w-7 h-7 rounded-full text-slate-400 dark:text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center active:scale-90 transition-all"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </motion.div>
            )}

            {/* Reading Controls Pill (second in DOM: LEFT of audio capsule in RTL when side-by-side, ABOVE audio bar when stacked via flex-col-reverse, centered standalone when audio is closed) */}
            {readingControls && renderReadingPill(!isAudioVisible)}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
