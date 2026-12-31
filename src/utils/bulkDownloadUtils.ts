import type { DownloadedSurahRecord } from '../services/quranAudioOffline';
import {
  AudioFormat,
  RECITERS,
  ReciterId,
  TOTAL_SURAHS,
  buildDownloadedAudioKey,
  formatBytesArabic,
} from './quranAudioUtils';

export type BulkDownloadScope = 'juz30' | 'full';
export type BulkDownloadStatus = 'idle' | 'running' | 'paused' | 'completed' | 'error';

export interface BulkDownloadTaskMeta {
  reciterId: ReciterId;
  scope: BulkDownloadScope;
  format: AudioFormat;
  targetSurahIds: number[];
  failedSurahIds: number[];
}

export interface ReciterDownloadSummary {
  reciterId: ReciterId;
  count: number;
  bytes: number;
  isComplete: boolean;
  isJuz30Complete: boolean;
  missingJuz30Count: number;
  missingFullCount: number;
}

export const FULL_QURAN_SURAH_IDS: readonly number[] = Array.from(
  { length: TOTAL_SURAHS },
  (_, i) => i + 1
);

export const JUZ_30_SURAH_IDS: readonly number[] = Array.from(
  { length: TOTAL_SURAHS - 77 },
  (_, i) => 78 + i
);

export function getTargetSurahIds(scope: BulkDownloadScope): number[] {
  return scope === 'juz30' ? [...JUZ_30_SURAH_IDS] : [...FULL_QURAN_SURAH_IDS];
}

export function getBulkScopeLabel(scope: BulkDownloadScope): string {
  return scope === 'juz30' ? 'جزء عمّ' : 'المصحف كاملًا (114 سورة)';
}

/**
 * Returns surah IDs from targetSurahIds that are not yet downloaded for the given reciter.
 * Preserves existing offline copies (whether MP3 or Opus) so we never re-download unnecessarily.
 */
export function computePendingSurahs(
  targetSurahIds: readonly number[],
  reciterId: ReciterId,
  downloadedMap: Record<string, DownloadedSurahRecord>
): number[] {
  return targetSurahIds.filter((surahId) => {
    const key = buildDownloadedAudioKey(reciterId, surahId);
    return !downloadedMap[key];
  });
}

/**
 * Returns which reciters already have the specified surah downloaded.
 */
export function getDownloadedRecitersForSurah(
  surahId: number,
  downloadedMap: Record<string, DownloadedSurahRecord>
): DownloadedSurahRecord[] {
  return RECITERS.map((r) => downloadedMap[buildDownloadedAudioKey(r.id, surahId)]).filter(
    (record): record is DownloadedSurahRecord => Boolean(record)
  );
}

/**
 * Returns reciter IDs ordered for offline playback of a surah:
 * 1. The requested reciter first (always tried first).
 * 2. Other reciters that have a recorded download for this surah, newest first.
 * 3. Remaining curated reciters (for Cache API safety scan if local metadata is stale).
 */
export function getOfflineReciterLookupOrder(
  requestedReciterId: ReciterId,
  surahId: number,
  downloadedMap: Record<string, DownloadedSurahRecord>
): { recordedFallbacks: ReciterId[]; unrecordedFallbacks: ReciterId[] } {
  const recordedFallbacks = getDownloadedRecitersForSurah(surahId, downloadedMap)
    .filter((record) => record.reciterId !== requestedReciterId)
    .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0))
    .map((record) => record.reciterId);

  const seen = new Set<ReciterId>([requestedReciterId, ...recordedFallbacks]);
  const unrecordedFallbacks = RECITERS.map((r) => r.id).filter((id) => !seen.has(id));

  return { recordedFallbacks, unrecordedFallbacks };
}

/**
 * Builds the Arabic offline error message, naming any other reciters that already have
 * the requested surah cached locally when the user explicitly chose an undownloaded reciter.
 */
export function buildOfflineUnavailableMessage(
  requestedReciterId: ReciterId,
  surahId: number,
  downloadedMap: Record<string, DownloadedSurahRecord>,
  explicitReciterChoice: boolean
): string {
  if (!explicitReciterChoice) {
    return 'لا يوجد اتصال بالإنترنت وهذه السورة غير محمّلة على جهازك.';
  }
  const availableNames = getDownloadedRecitersForSurah(surahId, downloadedMap)
    .filter((record) => record.reciterId !== requestedReciterId)
    .sort((a, b) => (b.downloadedAt || 0) - (a.downloadedAt || 0))
    .map((record) => RECITERS.find((r) => r.id === record.reciterId)?.shortName)
    .filter((name): name is string => Boolean(name));

  const requestedName =
    RECITERS.find((r) => r.id === requestedReciterId)?.shortName ?? 'هذا القارئ';

  if (availableNames.length > 0) {
    return `لا يوجد اتصال بالإنترنت والسورة غير محمّلة بصوت ${requestedName}. المتاح بدون نت: ${availableNames.join('، ')}.`;
  }
  return `لا يوجد اتصال بالإنترنت وهذه السورة غير محمّلة بصوت ${requestedName}.`;
}

/**
 * Summarizes downloaded surah counts and total bytes per curated reciter.
 */
export function summarizeDownloadsByReciter(
  downloadedMap: Record<string, DownloadedSurahRecord>
): Record<ReciterId, ReciterDownloadSummary> {
  const summaries = {} as Record<ReciterId, ReciterDownloadSummary>;

  for (const reciter of RECITERS) {
    let count = 0;
    let bytes = 0;
    for (const surahId of FULL_QURAN_SURAH_IDS) {
      const record = downloadedMap[buildDownloadedAudioKey(reciter.id, surahId)];
      if (record) {
        count += 1;
        bytes += record.bytes || 0;
      }
    }
    const missingJuz30Count = computePendingSurahs(JUZ_30_SURAH_IDS, reciter.id, downloadedMap).length;
    const missingFullCount = Math.max(0, TOTAL_SURAHS - count);

    summaries[reciter.id] = {
      reciterId: reciter.id,
      count,
      bytes,
      isComplete: missingFullCount === 0,
      isJuz30Complete: missingJuz30Count === 0,
      missingJuz30Count,
      missingFullCount,
    };
  }

  return summaries;
}

export function computeBulkProgressPercent(completedCount: number, totalCount: number): number {
  if (!Number.isFinite(totalCount) || totalCount <= 0) return 0;
  const safeCompleted = Math.max(0, Math.min(totalCount, completedCount));
  return Math.round((safeCompleted / totalCount) * 100);
}

/**
 * Approximate full-Quran sizes (in bytes) per format for pre-download guidance.
 * Based on verified MP3Quran CDN measurements (~706 MB Opus / ~1.6 GB MP3 for 114 surahs).
 */
export function estimateScopeSizeLabel(
  scope: BulkDownloadScope,
  format: AudioFormat,
  missingCount?: number
): string {
  const totalInScope = scope === 'juz30' ? JUZ_30_SURAH_IDS.length : TOTAL_SURAHS;
  const ratio =
    typeof missingCount === 'number' && totalInScope > 0
      ? Math.max(0, Math.min(1, missingCount / totalInScope))
      : 1;

  // Juz 30 is shorter surahs (~3.5% of full Quran duration), full Quran is 100%
  const fullBytes =
    format === 'opus' ? 710 * 1024 * 1024 : 1640 * 1024 * 1024;
  const baseBytes = scope === 'juz30' ? 28 * 1024 * 1024 * (format === 'opus' ? 1 : 2.2) : fullBytes;
  const estimated = Math.round(baseBytes * ratio);

  if (estimated <= 0) return '0 ك.ب';
  const mb = estimated / (1024 * 1024);
  if (mb >= 1024) {
    return `~${(mb / 1024).toFixed(1)} ج.ب`;
  }
  if (mb >= 1) {
    return `~${Math.round(mb)} م.ب`;
  }
  return `~${formatBytesArabic(estimated)}`;
}

export function formatStorageQuotaArabic(bytes: number | undefined): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return 'غير متاح';
  }
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(1)} ج.ب`;
  }
  if (mb >= 1) {
    return `${Math.round(mb)} م.ب`;
  }
  return formatBytesArabic(bytes);
}

/**
 * Determines whether a failed per-surah download should be retried.
 * Never retries user cancellations or explicit offline errors.
 */
export function shouldRetryDownloadError(error: unknown, isOnline: boolean): boolean {
  if (!isOnline) return false;
  if (!error) return true;
  if (typeof error === 'object' && 'name' in error && (error as { name?: unknown }).name === 'AbortError') {
    return false;
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/لا يدعم حفظ|اتصال بالإنترنت/i.test(message)) {
    return false;
  }
  return true;
}

export function getRecommendedConcurrency(saveData?: boolean, effectiveType?: string): number {
  if (saveData) return 1;
  if (effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g') {
    return 1;
  }
  return 2;
}
