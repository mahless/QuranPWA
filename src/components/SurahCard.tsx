import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';
import { KaabaIcon, MedinaIcon } from '../assets/SurahIcons';
import { Surah } from '../types/quran';
import { useAudioStore } from '../store/useAudioStore';
import { getDownloadedRecitersForSurah } from '../utils/bulkDownloadUtils';
import AyahNumber from './AyahNumber';

interface SurahCardProps {
  key?: React.Key;
  surah: Surah;
  index: number;
}

export default function SurahCard({ surah, index }: SurahCardProps) {
  const isMeccan = surah.revelationType === 'Meccan';
  const downloadedMap = useAudioStore((state) => state.downloadedMap);
  const downloadingKey = useAudioStore((state) => state.downloadingKey);
  const bulkStatus = useAudioStore((state) => state.bulkDownload.status);
  const bulkCurrentSurahId = useAudioStore((state) => state.bulkDownload.currentSurahId);
  const setSurahDownloadModalId = useAudioStore((state) => state.setSurahDownloadModalId);

  const downloadedRecords = useMemo(
    () => getDownloadedRecitersForSurah(surah.number, downloadedMap),
    [downloadedMap, surah.number]
  );
  const isDownloaded = downloadedRecords.length > 0;
  const isDownloading =
    Boolean(downloadingKey?.endsWith(`:${surah.number}`)) ||
    (bulkStatus === 'running' && bulkCurrentSurahId === surah.number);

  const downloadAriaLabel = isDownloading
    ? `جارٍ تحميل سورة ${surah.name}`
    : isDownloaded
      ? `سورة ${surah.name} محمّلة (${downloadedRecords.length}) — خيارات التحميل`
      : `تحميل سورة ${surah.name} للاستماع بدون إنترنت`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.35) }}
    >
      <div className="glass p-2 rounded-2xl card-shadow flex items-center gap-2 border border-transparent hover:border-primary/15 dark:hover:border-emerald-500/20 transition-all">
        <Link
          to={`/surahs/${surah.number}`}
          className="flex items-center gap-3 min-w-0 flex-1 active:scale-[0.985] transition-transform"
        >
          <AyahNumber
            number={surah.number}
            size="lg"
            className="flex-shrink-0"
          />
          <div className="min-w-0 flex-1">
            <h3 className="text-2xl quran-name text-black dark:text-slate-100 truncate">
              {surah.name}
            </h3>
            <p className="text-xs text-black/60 dark:text-slate-400 truncate">
              {isMeccan ? 'مكية' : 'مدنية'} • {surah.versesCount} آية
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0 pl-0.5">
          <button
            type="button"
            onClick={() => setSurahDownloadModalId(surah.number)}
            aria-label={downloadAriaLabel}
            title={downloadAriaLabel}
            className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-90 relative ${
              isDownloading
                ? 'bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-400'
                : isDownloaded
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                  : 'text-slate-400 dark:text-slate-500 hover:text-primary dark:hover:text-emerald-400 hover:bg-primary/5 dark:hover:bg-emerald-500/10'
            }`}
          >
            {isDownloading ? (
              <Loader2 size={17} className="animate-spin" />
            ) : isDownloaded ? (
              <>
                <CheckCircle2 size={18} strokeWidth={2.2} />
                {downloadedRecords.length > 1 && (
                  <span className="absolute -top-0.5 -left-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-emerald-600 dark:bg-emerald-500 text-white text-[9px] font-black leading-[14px] text-center">
                    {downloadedRecords.length}
                  </span>
                )}
              </>
            ) : (
              <Download size={17} strokeWidth={2} />
            )}
          </button>

          <Link
            to={`/surahs/${surah.number}`}
            aria-hidden="true"
            tabIndex={-1}
            className="flex items-center justify-center shrink-0"
          >
            {isMeccan ? (
              <KaabaIcon size={30} className="flex-shrink-0" />
            ) : (
              <MedinaIcon size={34} className="flex-shrink-0" />
            )}
          </Link>
        </div>
      </div>
    </motion.div>
  );
}
