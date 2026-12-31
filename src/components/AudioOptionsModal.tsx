import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  Download,
  Gauge,
  HardDrive,
  Infinity as InfinityIcon,
  Moon,
  Repeat,
  SlidersHorizontal,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import surahsData from '../data/surahs.json';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { useScrollLock } from '../hooks/useScrollLock';
import { useAudioStore } from '../store/useAudioStore';
import { quranAudioController } from '../services/quranAudioController';
import {
  AUDIO_QUALITY_OPTIONS,
  PLAYBACK_RATES,
  REPEAT_COUNT_OPTIONS,
  ReciterId,
  RepeatMode,
  SLEEP_TIMER_PRESETS,
  buildDownloadedAudioKey,
  detectOpusSupport,
  formatBytesArabic,
  formatSleepCountdown,
  getReciterById,
} from '../utils/quranAudioUtils';
import { isValidRepeatRange } from '../utils/floatingLayoutUtils';
import { ConfirmDialog } from './ConfirmDialog';

type PendingAudioDelete =
  | { type: 'single'; reciterId: ReciterId; surahId: number; label: string }
  | { type: 'all'; count: number }
  | null;

interface SurahMeta {
  number: number;
  name: string;
  versesCount: number;
}

const surahsList = surahsData as SurahMeta[];

function getSurahMeta(id: number | null): SurahMeta | undefined {
  if (!id) return undefined;
  return surahsList.find((s) => s.number === id);
}

const REPEAT_OPTIONS: Array<{ id: RepeatMode; label: string }> = [
  { id: 'none', label: 'إيقاف' },
  { id: 'ayah', label: 'الآية' },
  { id: 'range', label: 'مقطع' },
  { id: 'surah', label: 'السورة' },
];

export default function AudioOptionsModal() {
  const isOpen = useAudioStore((state) => state.isOptionsModalOpen);
  const reciterId = useAudioStore((state) => state.reciterId);
  const playbackRate = useAudioStore((state) => state.playbackRate);
  const audioQuality = useAudioStore((state) => state.audioQuality);
  const currentSurahId = useAudioStore((state) => state.currentSurahId);
  const currentAyah = useAudioStore((state) => state.currentAyah);
  const repeatMode = useAudioStore((state) => state.repeatMode);
  const repeatLimit = useAudioStore((state) => state.repeatLimit);
  const repeatRemaining = useAudioStore((state) => state.repeatRemaining);
  const repeatRange = useAudioStore((state) => state.repeatRange);
  const sleepTimerMode = useAudioStore((state) => state.sleepTimerMode);
  const sleepTimerEndsAt = useAudioStore((state) => state.sleepTimerEndsAt);
  const downloadedMap = useAudioStore((state) => state.downloadedMap);
  const downloadingKey = useAudioStore((state) => state.downloadingKey);
  const downloadProgress = useAudioStore((state) => state.downloadProgress);
  const downloadError = useAudioStore((state) => state.downloadError);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingDelete, setPendingDelete] = useState<PendingAudioDelete>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const close = () => useAudioStore.getState().setOptionsModalOpen(false);

  const handleConfirmDelete = async () => {
    if (!pendingDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      if (pendingDelete.type === 'all') {
        await quranAudioController.clearAllDownloads();
      } else {
        await quranAudioController.deleteDownloadedSurah(pendingDelete.reciterId, pendingDelete.surahId);
      }
      setPendingDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  useModalBackHandler(isOpen, close, 'audio_options');
  useScrollLock(isOpen);

  useEffect(() => {
    if (isOpen) {
      void quranAudioController.ensureDownloadsReconciled();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || sleepTimerMode !== 'minutes' || !sleepTimerEndsAt) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen, sleepTimerMode, sleepTimerEndsAt]);

  const surah = useMemo(() => getSurahMeta(currentSurahId), [currentSurahId]);
  const reciter = useMemo(() => getReciterById(reciterId), [reciterId]);
  const opusSupported = useMemo(() => detectOpusSupport(), []);
  const maxAyah = surah?.versesCount ?? 1;

  const currentDownloadKey = currentSurahId ? buildDownloadedAudioKey(reciterId, currentSurahId) : null;
  const currentDownloadRecord = currentDownloadKey ? downloadedMap[currentDownloadKey] : undefined;
  const isDownloadingCurrent = Boolean(currentDownloadKey && downloadingKey === currentDownloadKey);

  const downloadedList = useMemo(
    () => Object.values(downloadedMap).sort((a, b) => b.downloadedAt - a.downloadedAt),
    [downloadedMap]
  );
  const totalDownloadedBytes = useMemo(
    () => downloadedList.reduce((acc, item) => acc + (item.bytes || 0), 0),
    [downloadedList]
  );

  const remainingSleepMs =
    sleepTimerMode === 'minutes' && sleepTimerEndsAt ? Math.max(0, sleepTimerEndsAt - nowMs) : 0;

  const effectiveFrom = repeatRange?.fromAyah ?? Math.max(1, currentAyah ?? 1);
  const effectiveTo = repeatRange?.toAyah ?? Math.min(maxAyah, effectiveFrom + 2);

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="audio-options-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-emerald-950/60 z-[120] backdrop-blur-sm"
            onClick={close}
          />
        )}
        {isOpen && (
          <motion.div
            key="audio-options-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="خيارات التلاوة"
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 20 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 rounded-[2rem] z-[130] w-[93%] max-w-md max-h-[84vh] overflow-hidden flex flex-col shadow-2xl border border-emerald-500/25"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-emerald-500/15 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <SlidersHorizontal size={18} />
                </div>
                <div className="min-w-0 text-right">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-tight">
                    خيارات التلاوة
                  </h2>
                  {surah && (
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      سورة {surah.name} • {reciter.shortName}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="إغلاق خيارات التلاوة"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 active:scale-95 transition-transform shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable sections */}
            <div className="p-4 space-y-5 overflow-y-auto text-right">
              {/* 1. Playback speed */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                  <Gauge size={16} className="text-primary dark:text-emerald-400" />
                  <h3 className="text-sm font-black">سرعة القراءة</h3>
                </div>
                <div className="grid grid-cols-4 gap-2" dir="ltr">
                  {PLAYBACK_RATES.map((rate) => {
                    const active = playbackRate === rate;
                    return (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => quranAudioController.setPlaybackRate(rate)}
                        aria-pressed={active}
                        className={`py-2 rounded-xl text-sm font-bold border transition-all active:scale-95 ${
                          active
                            ? 'bg-primary dark:bg-emerald-500 text-white border-transparent shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60'
                        }`}
                      >
                        {rate}×
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="h-px bg-slate-100 dark:bg-slate-800" />

              {/* 1b. Audio Quality (API v4 Opus Data Saver / Standard MP3) */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <Wifi size={16} className="text-primary dark:text-emerald-400" />
                    <h3 className="text-sm font-black">جودة الصوت وتوفير البيانات</h3>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
                    {audioQuality === 'data_saver' && opusSupported ? 'Opus' : 'MP3'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {AUDIO_QUALITY_OPTIONS.map((option) => {
                    const active = audioQuality === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => void quranAudioController.setAudioQuality(option.id)}
                        aria-pressed={active}
                        className={`p-2.5 rounded-xl text-right border transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-primary dark:bg-emerald-500 text-white border-transparent shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black">{option.label}</span>
                          <span
                            className={`text-[10px] font-bold ${
                              active ? 'text-white/85' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {option.formatLabel}
                          </span>
                        </div>
                        <p
                          className={`text-[10px] mt-0.5 leading-snug ${
                            active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {option.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
                {audioQuality === 'data_saver' && !opusSupported && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    هذا المتصفح لا يدعم صيغة Opus؛ سيتم تشغيل MP3 تلقائياً لضمان التوافق.
                  </p>
                )}
              </section>

              <div className="h-px bg-slate-100 dark:bg-slate-800" />

              {/* 2. Repeat for memorization */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <Repeat size={16} className="text-primary dark:text-emerald-400" />
                    <h3 className="text-sm font-black">التكرار للحفظ</h3>
                  </div>
                  {repeatMode !== 'none' && (
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                      {repeatLimit === 0 ? 'مستمر' : `متبقي ${repeatRemaining}`}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {REPEAT_OPTIONS.map((opt) => {
                    const active = repeatMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => quranAudioController.setRepeatConfig({ mode: opt.id })}
                        aria-pressed={active}
                        className={`py-2 rounded-xl text-xs font-bold border transition-all active:scale-95 ${
                          active
                            ? 'bg-primary dark:bg-emerald-500 text-white border-transparent shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {repeatMode === 'range' && surah && (
                  <div className="grid grid-cols-2 gap-2.5 p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/15">
                    <label className="flex flex-col gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span>من آية</span>
                      <input
                        type="number"
                        min={1}
                        max={maxAyah}
                        value={effectiveFrom}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(maxAyah, Number(e.target.value) || 1));
                          quranAudioController.setRepeatConfig({
                            mode: 'range',
                            range: { fromAyah: val, toAyah: effectiveTo },
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-sm font-bold text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </label>
                    <label className="flex flex-col gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <span>إلى آية</span>
                      <input
                        type="number"
                        min={1}
                        max={maxAyah}
                        value={effectiveTo}
                        onChange={(e) => {
                          const val = Math.max(1, Math.min(maxAyah, Number(e.target.value) || 1));
                          quranAudioController.setRepeatConfig({
                            mode: 'range',
                            range: { fromAyah: effectiveFrom, toAyah: val },
                          });
                        }}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-sm font-bold text-center text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </label>
                    {!isValidRepeatRange(effectiveFrom, effectiveTo) && (
                      <p className="col-span-2 text-[11px] font-bold text-amber-600 dark:text-amber-400 text-center">
                        تنبيه: بداية النطاق أكبر من نهايته — سيتم التبديل بينهما تلقائياً.
                      </p>
                    )}
                  </div>
                )}

                {repeatMode !== 'none' && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                      عدد المرات:
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {REPEAT_COUNT_OPTIONS.map((count) => {
                        const active = repeatLimit === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() =>
                              quranAudioController.setRepeatConfig({ mode: repeatMode, limit: count })
                            }
                            aria-pressed={active}
                            aria-label={count === 0 ? 'تكرار مستمر' : `تكرار ${count} مرات`}
                            title={count === 0 ? 'تكرار مستمر' : `تكرار ${count} مرات`}
                            className={`px-3 py-1 rounded-lg text-xs font-bold border inline-flex items-center justify-center transition-all active:scale-95 ${
                              active
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {count === 0 ? <InfinityIcon size={14} /> : `${count}×`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              <div className="h-px bg-slate-100 dark:bg-slate-800" />

              {/* 3. Sleep Timer */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <Moon size={16} className="text-primary dark:text-emerald-400" />
                    <h3 className="text-sm font-black">مؤقت النوم</h3>
                  </div>
                  {sleepTimerMode === 'minutes' && remainingSleepMs > 0 && (
                    <span
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full tabular-nums"
                      dir="ltr"
                    >
                      {formatSleepCountdown(remainingSleepMs)}
                    </span>
                  )}
                  {sleepTimerMode === 'end_of_surah' && (
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-full">
                      نهاية السورة
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => quranAudioController.clearSleepTimer()}
                    aria-pressed={sleepTimerMode === 'off'}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all active:scale-95 ${
                      sleepTimerMode === 'off'
                        ? 'bg-primary dark:bg-emerald-500 text-white border-transparent shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60'
                    }`}
                  >
                    إيقاف
                  </button>
                  {SLEEP_TIMER_PRESETS.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => quranAudioController.setSleepTimerMinutes(minutes)}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold border bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60 hover:border-emerald-500/30 active:scale-95 transition-all"
                    >
                      {minutes} د
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => quranAudioController.setSleepTimerEndOfSurah()}
                    aria-pressed={sleepTimerMode === 'end_of_surah'}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all active:scale-95 ${
                      sleepTimerMode === 'end_of_surah'
                        ? 'bg-amber-500 text-white border-transparent shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60'
                    }`}
                  >
                    نهاية السورة
                  </button>
                </div>
              </section>

              <div className="h-px bg-slate-100 dark:bg-slate-800" />

              {/* 4. Offline Audio Downloads */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                    <HardDrive size={16} className="text-primary dark:text-emerald-400" />
                    <h3 className="text-sm font-black">الاستماع بدون إنترنت</h3>
                  </div>
                  {totalDownloadedBytes > 0 && (
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      المستخدم: {formatBytesArabic(totalDownloadedBytes)}
                    </span>
                  )}
                </div>

                {surah && (
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          سورة {surah.name} — {reciter.shortName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {currentDownloadRecord
                            ? `محمّلة على جهازك (${formatBytesArabic(currentDownloadRecord.bytes)})`
                            : isDownloadingCurrent
                              ? `جارٍ التحميل... ${downloadProgress}%`
                              : 'غير محمّلة — تعمل بالإنترنت'}
                        </p>
                      </div>

                      {currentDownloadRecord ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <CheckCircle2 size={18} className="text-emerald-500" />
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() =>
                              setPendingDelete({
                                type: 'single',
                                reciterId,
                                surahId: surah.number,
                                label: `تحميل سورة ${surah.name}`,
                              })
                            }
                            aria-label={`حذف تحميل سورة ${surah.name}`}
                            className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center active:scale-95 disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ) : isDownloadingCurrent ? (
                        <button
                          type="button"
                          onClick={() => quranAudioController.cancelDownload()}
                          className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold shrink-0 active:scale-95"
                        >
                          إلغاء
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void quranAudioController.downloadSurah(reciterId, surah.number)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-bold shrink-0 active:scale-95 shadow-sm"
                        >
                          <Download size={14} />
                          <span>تحميل السورة</span>
                        </button>
                      )}
                    </div>

                    {isDownloadingCurrent && (
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full bg-primary dark:bg-emerald-400 transition-[width] duration-150"
                          style={{ width: `${downloadProgress}%` }}
                        />
                      </div>
                    )}

                    {downloadError && (
                      <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                        {downloadError}
                      </p>
                    )}
                  </div>
                )}

                {/* Downloaded surahs list */}
                {downloadedList.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                        السور المحمّلة ({downloadedList.length})
                      </span>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() =>
                          setPendingDelete({
                            type: 'all',
                            count: downloadedList.length,
                          })
                        }
                        className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
                      >
                        حذف الكل
                      </button>
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pl-1">
                      {downloadedList.map((item) => {
                        const meta = getSurahMeta(item.surahId);
                        const itemReciter = getReciterById(item.reciterId);
                        return (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-800/40 border border-slate-100 dark:border-slate-700/50"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                void quranAudioController.playSurah(item.surahId, {
                                  reciterId: item.reciterId,
                                  startAyah: 1,
                                  autoPlay: true,
                                });
                              }}
                              className="text-right min-w-0 flex-1"
                            >
                              <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                سورة {meta?.name ?? item.surahId} • {itemReciter.shortName}
                              </p>
                              <p className="text-[10px] text-slate-400 dark:text-slate-500">
                                {formatBytesArabic(item.bytes)} •{' '}
                                {(item.format ?? (item.audioUrl?.endsWith('.opus') ? 'opus' : 'mp3')).toUpperCase()}
                              </p>
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() =>
                                setPendingDelete({
                                  type: 'single',
                                  reciterId: item.reciterId,
                                  surahId: item.surahId,
                                  label: `سورة ${meta?.name ?? item.surahId} (${itemReciter.shortName})`,
                                })
                              }
                              aria-label={`حذف سورة ${meta?.name ?? item.surahId}`}
                              className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center shrink-0 disabled:opacity-50"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        isOpen={pendingDelete !== null}
        modalId="audio_delete_confirm"
        title={
          pendingDelete?.type === 'all'
            ? 'حذف جميع التلاوات المحمّلة؟'
            : 'حذف تحميل السورة؟'
        }
        description={
          pendingDelete?.type === 'all'
            ? `سيتم حذف ${pendingDelete.count} سورة محمّلة من ذاكرة الجهاز، ويمكنك إعادة تحميلها لاحقاً بالإنترنت.`
            : pendingDelete
              ? `هل أنت متأكد من حذف ${pendingDelete.label} من ذاكرة الجهاز؟`
              : ''
        }
        confirmLabel={pendingDelete?.type === 'all' ? 'نعم، حذف الكل' : 'نعم، حذف'}
        cancelLabel="تراجع"
        isConfirming={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!isDeleting) setPendingDelete(null);
        }}
      />
    </>
  );
}
