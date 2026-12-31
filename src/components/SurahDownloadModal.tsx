import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  CheckCircle2,
  Download,
  HardDrive,
  Play,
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
  downloadSurahForOffline,
  estimateSurahAudioBytes,
} from '../services/quranAudioOffline';
import {
  AUDIO_QUALITY_OPTIONS,
  AudioQuality,
  RECITERS,
  ReciterId,
  buildDownloadedAudioKey,
  detectOpusSupport,
  formatBytesArabic,
  getReciterById,
  resolveEffectiveAudioFormat,
} from '../utils/quranAudioUtils';
import { getDownloadedRecitersForSurah } from '../utils/bulkDownloadUtils';
import { ConfirmDialog } from './ConfirmDialog';

interface SurahMeta {
  number: number;
  name: string;
  versesCount: number;
  revelationType: 'Meccan' | 'Medinan';
}

const surahsList = surahsData as SurahMeta[];

export default function SurahDownloadModal() {
  const surahId = useAudioStore((state) => state.surahDownloadModalId);
  const defaultReciterId = useAudioStore((state) => state.reciterId);
  const defaultQuality = useAudioStore((state) => state.audioQuality);
  const downloadedMap = useAudioStore((state) => state.downloadedMap);
  const downloadingKey = useAudioStore((state) => state.downloadingKey);
  const downloadProgress = useAudioStore((state) => state.downloadProgress);
  const downloadError = useAudioStore((state) => state.downloadError);

  const isOpen = surahId !== null;
  const close = () => useAudioStore.getState().setSurahDownloadModalId(null);

  const [selectedReciterId, setSelectedReciterId] = useState<ReciterId>(defaultReciterId);
  const [selectedQuality, setSelectedQuality] = useState<AudioQuality>(defaultQuality);
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [isEstimating, setIsEstimating] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingDeleteReciter, setPendingDeleteReciter] = useState<ReciterId | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  const [localDownloading, setLocalDownloading] = useState(false);
  const [localProgress, setLocalProgress] = useState(0);

  const opusSupported = useMemo(() => detectOpusSupport(), []);
  const effectiveFormat = resolveEffectiveAudioFormat(selectedQuality, opusSupported);

  useModalBackHandler(isOpen, close, 'surah_download_modal');
  useScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedReciterId(defaultReciterId);
    setSelectedQuality(defaultQuality);
    setLocalError(null);
    void quranAudioController.ensureDownloadsReconciled();
  }, [isOpen, surahId, defaultReciterId, defaultQuality]);

  useEffect(() => {
    if (!isOpen || !surahId) {
      setEstimatedBytes(null);
      return;
    }
    let cancelled = false;
    setIsEstimating(true);
    setEstimatedBytes(null);
    void estimateSurahAudioBytes(selectedReciterId, surahId, effectiveFormat).then((bytes) => {
      if (!cancelled) {
        setEstimatedBytes(bytes);
        setIsEstimating(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, surahId, selectedReciterId, effectiveFormat]);

  const surah = useMemo(
    () => (surahId ? surahsList.find((s) => s.number === surahId) : undefined),
    [surahId]
  );
  const selectedReciter = useMemo(
    () => getReciterById(selectedReciterId),
    [selectedReciterId]
  );
  const downloadedForThisSurah = useMemo(
    () => (surahId ? getDownloadedRecitersForSurah(surahId, downloadedMap) : []),
    [surahId, downloadedMap]
  );

  const currentKey = surahId ? buildDownloadedAudioKey(selectedReciterId, surahId) : null;
  const currentRecord = currentKey ? downloadedMap[currentKey] : undefined;
  const isDownloadingThis =
    localDownloading || Boolean(currentKey && downloadingKey === currentKey);
  const activeProgress = localDownloading ? localProgress : downloadProgress;

  const handleDownload = async () => {
    if (!surahId || isDownloadingThis) return;
    setLocalError(null);
    const controller = new AbortController();
    setAbortController(controller);
    setLocalDownloading(true);
    setLocalProgress(0);
    useAudioStore.getState().patchPlayback({
      downloadingKey: buildDownloadedAudioKey(selectedReciterId, surahId),
      downloadProgress: 0,
      downloadError: null,
    });

    try {
      const record = await downloadSurahForOffline(selectedReciterId, surahId, {
        format: effectiveFormat,
        signal: controller.signal,
        onProgress: (percent) => {
          setLocalProgress(percent);
          useAudioStore.getState().patchPlayback({ downloadProgress: percent });
        },
      });
      const latest = useAudioStore.getState();
      latest.patchPlayback({
        downloadedMap: { ...latest.downloadedMap, [record.key]: record },
        downloadingKey: null,
        downloadProgress: 0,
        downloadError: null,
      });
    } catch (error) {
      if (!controller.signal.aborted) {
        const msg =
          error instanceof Error ? error.message : 'تعذر تحميل السورة للاستماع بدون إنترنت.';
        setLocalError(msg);
      }
      useAudioStore.getState().patchPlayback({
        downloadingKey: null,
        downloadProgress: 0,
      });
    } finally {
      setLocalDownloading(false);
      setAbortController(null);
    }
  };

  const handleCancel = () => {
    abortController?.abort();
    quranAudioController.cancelDownload();
    setLocalDownloading(false);
    setAbortController(null);
  };

  const handleConfirmDelete = async () => {
    if (!surahId || !pendingDeleteReciter || isDeleting) return;
    setIsDeleting(true);
    try {
      await quranAudioController.deleteDownloadedSurah(pendingDeleteReciter, surahId);
      setPendingDeleteReciter(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePlayOffline = (reciterIdToPlay: ReciterId) => {
    if (!surahId) return;
    close();
    void quranAudioController.playSurah(surahId, {
      reciterId: reciterIdToPlay,
      startAyah: 1,
      autoPlay: true,
    });
  };

  const deleteReciterMeta = pendingDeleteReciter ? getReciterById(pendingDeleteReciter) : null;
  const shownError = localError ?? downloadError;

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            key="surah-dl-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-emerald-950/60 z-[120] backdrop-blur-sm"
            onClick={close}
          />
        )}
        {isOpen && surah && (
          <motion.div
            key="surah-dl-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`تحميل سورة ${surah.name}`}
            initial={{ opacity: 0, scale: 0.94, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 20 }}
            transition={{ type: 'spring', damping: 26, stiffness: 260 }}
            className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-slate-900 rounded-[2rem] z-[130] w-[93%] max-w-md max-h-[85vh] overflow-hidden flex flex-col shadow-2xl border border-emerald-500/25"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-emerald-500/15 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center justify-center shrink-0">
                  <Download size={18} />
                </div>
                <div className="min-w-0 text-right">
                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-tight truncate">
                    تحميل سورة <span className="quran-name">{surah.name}</span>
                  </h2>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                    {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} • {surah.versesCount} آية • حفظ داخل التطبيق
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="إغلاق نافذة التحميل"
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 active:scale-95 transition-transform shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto text-right">
              {/* Reciter selection */}
              <section className="space-y-2">
                <p className="text-xs font-black text-slate-600 dark:text-slate-300">اختر القارئ</p>
                <div className="grid grid-cols-2 gap-2">
                  {RECITERS.map((reciter) => {
                    const isSelected = reciter.id === selectedReciterId;
                    const hasDownloaded = Boolean(
                      downloadedMap[buildDownloadedAudioKey(reciter.id, surah.number)]
                    );
                    return (
                      <button
                        key={reciter.id}
                        type="button"
                        onClick={() => {
                          setSelectedReciterId(reciter.id);
                          setLocalError(null);
                        }}
                        aria-pressed={isSelected}
                        className={`px-3 py-2.5 rounded-xl border text-right transition-all active:scale-[0.98] flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/40 text-emerald-800 dark:text-emerald-200'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/60 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span className="text-xs font-bold truncate">{reciter.shortName}</span>
                        {hasDownloaded ? (
                          <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        ) : isSelected ? (
                          <Check size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Quality selection */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Wifi size={14} className="text-primary dark:text-emerald-400" />
                    <p className="text-xs font-black">الجودة والحجم</p>
                  </div>
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {isEstimating
                      ? 'جارٍ حساب الحجم...'
                      : estimatedBytes
                        ? `الحجم: ${formatBytesArabic(estimatedBytes)}`
                        : effectiveFormat.toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {AUDIO_QUALITY_OPTIONS.map((option) => {
                    const active = selectedQuality === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setSelectedQuality(option.id)}
                        aria-pressed={active}
                        className={`p-2.5 rounded-xl text-right border transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-primary dark:bg-emerald-500 text-white border-transparent shadow-sm'
                            : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200/70 dark:border-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-black">{option.label}</span>
                          <span className={`text-[10px] font-bold ${active ? 'text-white/85' : 'text-slate-400'}`}>
                            {option.formatLabel}
                          </span>
                        </div>
                        <p className={`text-[10px] mt-0.5 ${active ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'}`}>
                          {option.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>
                {selectedQuality === 'data_saver' && !opusSupported && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    متصفحك لا يدعم Opus؛ سيتم التحميل بصيغة MP3 تلقائيًا.
                  </p>
                )}
              </section>

              {/* Primary Action Area */}
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
                {currentRecord ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-black text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 size={15} />
                          <span>محمّلة بصوت {selectedReciter.shortName}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {formatBytesArabic(currentRecord.bytes)} •{' '}
                          {(currentRecord.format ?? (currentRecord.audioUrl.endsWith('.opus') ? 'opus' : 'mp3')).toUpperCase()}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setPendingDeleteReciter(selectedReciterId)}
                        aria-label={`حذف تحميل سورة ${surah.name} بصوت ${selectedReciter.shortName}`}
                        className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 active:scale-95 disabled:opacity-50"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePlayOffline(selectedReciterId)}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary dark:bg-emerald-500 text-white text-xs font-black shadow-sm active:scale-[0.98]"
                    >
                      <Play size={14} fill="currentColor" />
                      <span>تشغيل السورة الآن</span>
                    </button>
                  </>
                ) : isDownloadingThis ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                      <span>جارٍ التحميل ({selectedReciter.shortName})...</span>
                      <span>{activeProgress}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full bg-primary dark:bg-emerald-400 transition-[width] duration-150"
                        style={{ width: `${activeProgress}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="w-full py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black active:scale-[0.98]"
                    >
                      إلغاء التحميل
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-primary dark:bg-emerald-500 text-white text-sm font-black shadow-sm active:scale-[0.98]"
                  >
                    <Download size={16} />
                    <span>
                      تحميل {estimatedBytes ? `(${formatBytesArabic(estimatedBytes)})` : 'السورة'}
                    </span>
                  </button>
                )}

                {shownError && (
                  <p className="text-xs font-bold text-rose-600 dark:text-rose-400">
                    {shownError}
                  </p>
                )}
              </div>

              {/* Other downloaded reciters for this surah */}
              {downloadedForThisSurah.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <HardDrive size={12} />
                      <span>النسخ المحمّلة لهذه السورة ({downloadedForThisSurah.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        useAudioStore.getState().setDownloadManagerOpen(true);
                      }}
                      className="text-primary dark:text-emerald-400 font-black hover:underline"
                    >
                      إدارة التنزيلات
                    </button>
                  </div>
                  <div className="space-y-1">
                    {downloadedForThisSurah.map((item) => {
                      const rec = getReciterById(item.reciterId);
                      const fmt = (item.format ?? (item.audioUrl.endsWith('.opus') ? 'opus' : 'mp3')).toUpperCase();
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800/40 border border-slate-100 dark:border-slate-700/50 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => handlePlayOffline(item.reciterId)}
                            className="text-right min-w-0 flex-1 font-bold text-slate-700 dark:text-slate-200 truncate"
                          >
                            {rec.shortName} • {formatBytesArabic(item.bytes)} • {fmt}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setPendingDeleteReciter(item.reciterId)}
                            aria-label={`حذف نسخة ${rec.shortName}`}
                            className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 flex items-center justify-center shrink-0"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        isOpen={pendingDeleteReciter !== null && surah !== undefined}
        modalId="surah_download_delete_confirm"
        title="حذف تحميل السورة؟"
        description={
          surah && deleteReciterMeta
            ? `هل أنت متأكد من حذف سورة ${surah.name} بصوت ${deleteReciterMeta.shortName} من ذاكرة التطبيق؟`
            : ''
        }
        confirmLabel="نعم، حذف"
        cancelLabel="تراجع"
        isConfirming={isDeleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!isDeleting) setPendingDeleteReciter(null);
        }}
      />
    </>
  );
}
