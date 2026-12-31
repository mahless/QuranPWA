import test from 'node:test';
import assert from 'node:assert/strict';
import type { DownloadedSurahRecord } from '../services/quranAudioOffline';
import {
  FULL_QURAN_SURAH_IDS,
  JUZ_30_SURAH_IDS,
  buildOfflineUnavailableMessage,
  computeBulkProgressPercent,
  computePendingSurahs,
  estimateScopeSizeLabel,
  formatStorageQuotaArabic,
  getDownloadedRecitersForSurah,
  getOfflineReciterLookupOrder,
  getRecommendedConcurrency,
  shouldRetryDownloadError,
  summarizeDownloadsByReciter,
} from './bulkDownloadUtils';

function makeRecord(reciterId: DownloadedSurahRecord['reciterId'], surahId: number, bytes: number, format: 'opus' | 'mp3' = 'opus'): DownloadedSurahRecord {
  return {
    key: `${reciterId}:${surahId}`,
    reciterId,
    surahId,
    bytes,
    downloadedAt: 1700000000000,
    audioUrl: `https://cdn.mp3quran.net/audio/test/${String(surahId).padStart(3, '0')}.${format}`,
    timingUrl: `https://api.mp3quran.net/v4/test/${surahId}`,
    format,
  };
}

test('surah scope lists cover exact Juz 30 (78..114) and Full Quran (1..114)', () => {
  assert.equal(FULL_QURAN_SURAH_IDS.length, 114);
  assert.equal(FULL_QURAN_SURAH_IDS[0], 1);
  assert.equal(FULL_QURAN_SURAH_IDS[113], 114);

  assert.equal(JUZ_30_SURAH_IDS.length, 37);
  assert.equal(JUZ_30_SURAH_IDS[0], 78);
  assert.equal(JUZ_30_SURAH_IDS[36], 114);
});

test('computePendingSurahs skips already-downloaded surahs regardless of format', () => {
  const map: Record<string, DownloadedSurahRecord> = {
    'alafasy:78': makeRecord('alafasy', 78, 500_000, 'mp3'),
    'alafasy:79': makeRecord('alafasy', 79, 250_000, 'opus'),
    'husary:80': makeRecord('husary', 80, 400_000, 'opus'),
  };
  const pending = computePendingSurahs([78, 79, 80, 81], 'alafasy', map);
  assert.deepEqual(pending, [80, 81]);
});

test('getDownloadedRecitersForSurah returns only reciters holding that surah', () => {
  const map: Record<string, DownloadedSurahRecord> = {
    'minshawi:18': makeRecord('minshawi', 18, 4_000_000, 'opus'),
    'alafasy:18': makeRecord('alafasy', 18, 3_500_000, 'opus'),
    'alafasy:1': makeRecord('alafasy', 1, 380_000, 'opus'),
  };
  const result = getDownloadedRecitersForSurah(18, map);
  assert.deepEqual(result.map((r) => r.reciterId), ['minshawi', 'alafasy']);
});

test('summarizeDownloadsByReciter calculates accurate counts, bytes, and completion flags', () => {
  const map: Record<string, DownloadedSurahRecord> = {};
  for (const id of JUZ_30_SURAH_IDS) {
    map[`alafasy:${id}`] = makeRecord('alafasy', id, 100_000, 'opus');
  }
  map['minshawi:1'] = makeRecord('minshawi', 1, 315_000, 'opus');

  const summary = summarizeDownloadsByReciter(map);
  assert.equal(summary.alafasy.count, 37);
  assert.equal(summary.alafasy.bytes, 3_700_000);
  assert.equal(summary.alafasy.isJuz30Complete, true);
  assert.equal(summary.alafasy.isComplete, false);
  assert.equal(summary.alafasy.missingJuz30Count, 0);
  assert.equal(summary.alafasy.missingFullCount, 77);

  assert.equal(summary.minshawi.count, 1);
  assert.equal(summary.minshawi.isJuz30Complete, false);
  assert.equal(summary.minshawi.missingJuz30Count, 37);
});

test('progress percent, storage estimate labels, and retry/concurrency rules behave safely', () => {
  assert.equal(computeBulkProgressPercent(0, 0), 0);
  assert.equal(computeBulkProgressPercent(57, 114), 50);
  assert.equal(computeBulkProgressPercent(150, 114), 100);

  assert.equal(estimateScopeSizeLabel('full', 'opus'), '~710 م.ب');
  assert.equal(estimateScopeSizeLabel('full', 'mp3'), '~1.6 ج.ب');
  assert.equal(estimateScopeSizeLabel('juz30', 'opus', 0), '0 ك.ب');

  assert.equal(formatStorageQuotaArabic(undefined), 'غير متاح');
  assert.equal(formatStorageQuotaArabic(512 * 1024 * 1024), '512 م.ب');
  assert.equal(formatStorageQuotaArabic(2.5 * 1024 * 1024 * 1024), '2.5 ج.ب');

  const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
  assert.equal(shouldRetryDownloadError(abortErr, true), false);
  assert.equal(shouldRetryDownloadError(new Error('network'), false), false);
  assert.equal(shouldRetryDownloadError(new Error('يلزم توفر اتصال بالإنترنت لتحميل السورة.'), true), false);
  assert.equal(shouldRetryDownloadError(new Error('HTTP 503'), true), true);

  assert.equal(getRecommendedConcurrency(true, '4g'), 1);
  assert.equal(getRecommendedConcurrency(false, '3g'), 1);
  assert.equal(getRecommendedConcurrency(false, '4g'), 2);
});

test('getOfflineReciterLookupOrder prioritizes newest downloaded fallback reciters before unrecorded scan', () => {
  const olderAlafasy = { ...makeRecord('alafasy', 78, 500_000, 'opus'), downloadedAt: 1000 };
  const newerBadr = { ...makeRecord('badr_turki', 78, 600_000, 'opus'), downloadedAt: 2000 };
  const map: Record<string, DownloadedSurahRecord> = {
    'alafasy:78': olderAlafasy,
    'badr_turki:78': newerBadr,
  };

  const order = getOfflineReciterLookupOrder('minshawi', 78, map);
  assert.deepEqual(order.recordedFallbacks, ['badr_turki', 'alafasy']);
  assert.equal(order.unrecordedFallbacks.includes('minshawi'), false);
  assert.equal(order.unrecordedFallbacks.includes('badr_turki'), false);
  assert.equal(order.unrecordedFallbacks.includes('alafasy'), false);
  assert.equal(order.unrecordedFallbacks.length, 3);
});

test('buildOfflineUnavailableMessage names downloaded reciters when user explicitly picks an undownloaded reciter', () => {
  const map: Record<string, DownloadedSurahRecord> = {
    'badr_turki:78': { ...makeRecord('badr_turki', 78, 600_000, 'opus'), downloadedAt: 2000 },
  };

  assert.equal(
    buildOfflineUnavailableMessage('minshawi', 78, map, false),
    'لا يوجد اتصال بالإنترنت وهذه السورة غير محمّلة على جهازك.'
  );
  assert.equal(
    buildOfflineUnavailableMessage('minshawi', 78, map, true),
    'لا يوجد اتصال بالإنترنت والسورة غير محمّلة بصوت المنشاوي. المتاح بدون نت: بدر التركي.'
  );
  assert.equal(
    buildOfflineUnavailableMessage('minshawi', 1, map, true),
    'لا يوجد اتصال بالإنترنت وهذه السورة غير محمّلة بصوت المنشاوي.'
  );
});
