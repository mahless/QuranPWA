import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECITERS,
  buildAyatTimingUrl,
  buildDownloadedAudioKey,
  buildLegacyAyatTimingUrlV3,
  buildSurahAudioUrl,
  clampPlaybackRate,
  evaluateRepeatBoundary,
  formatAudioTime,
  formatBytesArabic,
  formatSleepCountdown,
  formatSurahNumber,
  getNextAyahTarget,
  getPrevAyahTarget,
  getReciterById,
  isPastRangeEnd,
  isTimingUrlExactMatch,
  isTimingsValidForSurah,
  normalizeAudioQuality,
  normalizeRepeatRange,
  parseAyatTimings,
  resolveActiveAyahFromTime,
  resolveEffectiveAudioFormat,
  resolveFallbackResumeSeconds,
  resolveSeekResult,
  resolveSeekTimeForAyah,
  shouldAcceptTimeUpdateDuringSeek,
} from './quranAudioUtils';

test('RECITERS contains all 6 curated reciters with unique IDs, readIds, and v4Codes', () => {
  assert.equal(RECITERS.length, 6);
  const ids = new Set(RECITERS.map((r) => r.id));
  const readIds = new Set(RECITERS.map((r) => r.readId));
  const v4Codes = new Set(RECITERS.map((r) => r.v4Code));
  assert.equal(ids.size, 6);
  assert.equal(readIds.size, 6);
  assert.equal(v4Codes.size, 6);
  assert.ok(RECITERS.some((r) => r.name.includes('المنشاوي')));
  assert.ok(RECITERS.some((r) => r.name.includes('الحصري')));
  assert.ok(RECITERS.some((r) => r.name.includes('السديس')));
  assert.ok(RECITERS.some((r) => r.name.includes('ماهر المعيقلي')));
  assert.ok(RECITERS.some((r) => r.name.includes('مشاري العفاسي')));
  assert.ok(RECITERS.some((r) => r.name.includes('بدر التركي')));
});

test('formatSurahNumber and URL builders produce valid CDN, API v4, and legacy v3 URLs', () => {
  assert.equal(formatSurahNumber(1), '001');
  assert.equal(formatSurahNumber(9), '009');
  assert.equal(formatSurahNumber(114), '114');

  const badr = getReciterById('badr_turki');
  assert.equal(
    buildSurahAudioUrl(badr, 2),
    'https://cdn.mp3quran.net/audio/badr-turki/r1/002.mp3'
  );
  assert.equal(
    buildSurahAudioUrl(badr, 2, 'opus'),
    'https://cdn.mp3quran.net/audio/badr-turki/r1/002.opus'
  );
  assert.equal(
    buildAyatTimingUrl(badr, 2),
    'https://api.mp3quran.net/v4/recitations/badr-turki/r1/surahs/2/ayah-timings'
  );
  assert.equal(
    buildLegacyAyatTimingUrlV3(badr, 2),
    'https://www.mp3quran.net/api/v3/ayat_timing?surah=2&read=254'
  );

  const maher = getReciterById('maher_muaiqly');
  assert.equal(
    buildSurahAudioUrl(maher, 18, 'opus'),
    'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/018.opus'
  );
  const alafasy = getReciterById('alafasy');
  assert.equal(
    buildAyatTimingUrl(alafasy, 36),
    'https://api.mp3quran.net/v4/recitations/mishary-alafasy/r1/surahs/36/ayah-timings'
  );
});

test('normalizeAudioQuality and resolveEffectiveAudioFormat handle Opus fallback cleanly', () => {
  assert.equal(normalizeAudioQuality('standard'), 'standard');
  assert.equal(normalizeAudioQuality('data_saver'), 'data_saver');
  assert.equal(normalizeAudioQuality('invalid'), 'data_saver');

  assert.equal(resolveEffectiveAudioFormat('data_saver', true), 'opus');
  assert.equal(resolveEffectiveAudioFormat('data_saver', false), 'mp3');
  assert.equal(resolveEffectiveAudioFormat('standard', true), 'mp3');
  assert.equal(resolveEffectiveAudioFormat('standard', false), 'mp3');
});

test('getReciterById falls back to default reciter for unknown ID', () => {
  assert.equal(getReciterById('unknown').id, 'minshawi');
  assert.equal(getReciterById(null).id, 'minshawi');
});

test('parseAyatTimings parses v3 arrays, v4 nested tuples, and merges split consecutive ayahs', () => {
  const parsedV3 = parseAyatTimings([
    { ayah: 2, start_time: 5000, end_time: 9000 },
    { ayah: -1, start_time: 0, end_time: 1000 },
    { ayah: 1, start_time: 1000, end_time: 4500 },
    { ayah: 3, start_time: 10000, end_time: 8000 }, // invalid end < start
    null,
  ]);
  assert.deepEqual(parsedV3, [
    { ayah: 1, start_time: 1000, end_time: 4500 },
    { ayah: 2, start_time: 5000, end_time: 9000 },
  ]);

  // API v4 format including split ayah (as in Maher Al-Muaiqly Surah 2 ayah 70)
  const parsedV4 = parseAyatTimings({
    data: {
      surah: 2,
      complete: true,
      ayahs: [
        [0, 1148, 4310],
        [70, 1128490, 1141466],
        [70, 1143946, 1148386],
        [71, 1149000, 1155000],
      ],
    },
  });
  assert.deepEqual(parsedV4, [
    { ayah: 0, start_time: 1148, end_time: 4310 },
    { ayah: 70, start_time: 1128490, end_time: 1148386 },
    { ayah: 71, start_time: 1149000, end_time: 1155000 },
  ]);
});

test('resolveActiveAyahFromTime handles Basmalah ayah 0, silence gaps, and Sudais without ayah 0', () => {
  const withBasmalah = [
    { ayah: 0, start_time: 0, end_time: 4054 },
    { ayah: 1, start_time: 4745, end_time: 11240 },
    { ayah: 2, start_time: 11670, end_time: 18025 },
  ];
  assert.equal(resolveActiveAyahFromTime(withBasmalah, 1200), 0);
  assert.equal(resolveActiveAyahFromTime(withBasmalah, 4300), 0); // gap after Basmalah
  assert.equal(resolveActiveAyahFromTime(withBasmalah, 5000), 1);
  assert.equal(resolveActiveAyahFromTime(withBasmalah, 11400), 1); // gap between 1 and 2
  assert.equal(resolveActiveAyahFromTime(withBasmalah, 12000), 2);
  assert.equal(resolveActiveAyahFromTime(withBasmalah, 25000), 2);

  // Sudais surah 2 omits explicit ayah 0 (starts at ayah 1 at 2537ms)
  const sudaisTimings = [
    { ayah: 1, start_time: 2537, end_time: 9398 },
    { ayah: 2, start_time: 9940, end_time: 15705 },
  ];
  assert.equal(resolveActiveAyahFromTime(sudaisTimings, 1000), 0);
  assert.equal(resolveActiveAyahFromTime(sudaisTimings, 3000), 1);
  assert.equal(resolveActiveAyahFromTime(sudaisTimings, 9700), 1);
});

test('resolveSeekTimeForAyah starts ayah 1 at 0s for natural Basmalah playback', () => {
  const timings = [
    { ayah: 0, start_time: 0, end_time: 4000 },
    { ayah: 1, start_time: 4500, end_time: 9000 },
    { ayah: 2, start_time: 9500, end_time: 15000 },
  ];
  assert.equal(resolveSeekTimeForAyah(timings, 1), 0);
  assert.equal(resolveSeekTimeForAyah(timings, 2), 9.5);
  assert.equal(resolveSeekTimeForAyah(timings, 99), 0);
});

test('isPastRangeEnd detects end of custom Wird range', () => {
  const timings = [
    { ayah: 1, start_time: 0, end_time: 4000 },
    { ayah: 2, start_time: 4500, end_time: 9000 },
    { ayah: 3, start_time: 9500, end_time: 15000 },
  ];
  const range = { startSurah: 1, startAyah: 1, endSurah: 2, endAyah: 2 };
  assert.equal(isPastRangeEnd(timings, 8999, 2, range), false);
  assert.equal(isPastRangeEnd(timings, 9000, 2, range), true);
  assert.equal(isPastRangeEnd(timings, 12000, 1, range), false);
});

test('next and previous ayah targets respect surah and range boundaries', () => {
  const juz30 = { startSurah: 78, startAyah: 1, endSurah: 114, endAyah: 6 };
  assert.deepEqual(getNextAyahTarget(78, 40, 40, juz30), { surahId: 79, ayah: 1 });
  assert.equal(getNextAyahTarget(114, 6, 6, juz30), null);
  assert.deepEqual(getPrevAyahTarget(79, 1, juz30, () => 40), { surahId: 78, ayah: 40 });
  assert.deepEqual(getPrevAyahTarget(78, 1, juz30, () => 40), { surahId: 78, ayah: 1 });

  const customWird = { startSurah: 2, startAyah: 5, endSurah: 2, endAyah: 10 };
  assert.deepEqual(getPrevAyahTarget(2, 5, customWird, () => 286), { surahId: 2, ayah: 5 });
  assert.equal(getNextAyahTarget(2, 10, 286, customWird), null);
});

test('formatAudioTime formats seconds accurately', () => {
  assert.equal(formatAudioTime(0), '0:00');
  assert.equal(formatAudioTime(-5), '0:00');
  assert.equal(formatAudioTime(9), '0:09');
  assert.equal(formatAudioTime(65), '1:05');
  assert.equal(formatAudioTime(3725), '1:02:05');
});

test('clampPlaybackRate snaps to supported speed presets', () => {
  assert.equal(clampPlaybackRate(0.75), 0.75);
  assert.equal(clampPlaybackRate(1.1), 1);
  assert.equal(clampPlaybackRate(1.3), 1.25);
  assert.equal(clampPlaybackRate(2.0), 1.5);
  assert.equal(clampPlaybackRate(NaN), 1);
});

test('normalizeRepeatRange orders and clamps ayahs inside surah', () => {
  assert.deepEqual(normalizeRepeatRange(5, 2, 10), { fromAyah: 2, toAyah: 5 });
  assert.deepEqual(normalizeRepeatRange(0, 99, 7), { fromAyah: 1, toAyah: 7 });
});

test('evaluateRepeatBoundary handles infinite and finite ayah/range repeats accurately', () => {
  const timings = [
    { ayah: 0, start_time: 0, end_time: 4000 },
    { ayah: 1, start_time: 4500, end_time: 9000 },
    { ayah: 2, start_time: 9500, end_time: 15000 },
    { ayah: 3, start_time: 15500, end_time: 21000 },
  ];

  // Infinite ayah repeat
  assert.deepEqual(
    evaluateRepeatBoundary({
      mode: 'ayah',
      timings,
      currentTimeMs: 8960,
      activeAyah: 1,
      repeatRange: null,
      repeatRemaining: 0,
      repeatLimit: 0,
    }),
    { action: 'seek', seekSeconds: 4.5, nextRemaining: 0, targetAyah: 1 }
  );

  // Before boundary -> none
  assert.deepEqual(
    evaluateRepeatBoundary({
      mode: 'ayah',
      timings,
      currentTimeMs: 8200,
      activeAyah: 1,
      repeatRange: null,
      repeatRemaining: 0,
      repeatLimit: 0,
    }),
    { action: 'none' }
  );

  // Finite range repeat decrements remaining, stops repeating when remaining === 1
  assert.deepEqual(
    evaluateRepeatBoundary({
      mode: 'range',
      timings,
      currentTimeMs: 20980,
      activeAyah: 3,
      repeatRange: { fromAyah: 2, toAyah: 3 },
      repeatRemaining: 3,
      repeatLimit: 3,
    }),
    { action: 'seek', seekSeconds: 9.5, nextRemaining: 2, targetAyah: 2 }
  );

  assert.deepEqual(
    evaluateRepeatBoundary({
      mode: 'range',
      timings,
      currentTimeMs: 20980,
      activeAyah: 3,
      repeatRange: { fromAyah: 2, toAyah: 3 },
      repeatRemaining: 1,
      repeatLimit: 3,
    }),
    { action: 'none' }
  );

  // Ignore Basmalah (ayah 0) in ayah repeat mode
  assert.deepEqual(
    evaluateRepeatBoundary({
      mode: 'ayah',
      timings,
      currentTimeMs: 3980,
      activeAyah: 0,
      repeatRange: null,
      repeatRemaining: 0,
      repeatLimit: 0,
    }),
    { action: 'none' }
  );
});

test('formatSleepCountdown, buildDownloadedAudioKey, and formatBytesArabic format cleanly', () => {
  assert.equal(formatSleepCountdown(0), '0:00');
  assert.equal(formatSleepCountdown(61000), '1:01');
  assert.equal(formatSleepCountdown(3661000), '1:01:01');
  assert.equal(buildDownloadedAudioKey('badr_turki', 18), 'badr_turki:18');
  assert.equal(formatBytesArabic(512), '1 ك.ب');
  assert.equal(formatBytesArabic(512 * 1024), '512 ك.ب');
  assert.equal(formatBytesArabic(2.4 * 1024 * 1024), '2.4 م.ب');
  assert.equal(formatBytesArabic(18.6 * 1024 * 1024), '19 م.ب');
});

test('resolveSeekResult reports missing ayahs honestly instead of highlighting wrong verse at 0s', () => {
  const timings = [
    { ayah: 0, start_time: 0, end_time: 4000 },
    { ayah: 1, start_time: 4500, end_time: 9000 },
    { ayah: 16, start_time: 280745, end_time: 312390 },
  ];
  assert.deepEqual(resolveSeekResult(timings, 1), { found: true, seconds: 0, effectiveAyah: 1 });
  assert.deepEqual(resolveSeekResult(timings, 16), { found: true, seconds: 280.745, effectiveAyah: 16 });
  assert.deepEqual(resolveSeekResult(timings, 99), { found: false, seconds: 0, effectiveAyah: 1 });
  assert.deepEqual(resolveSeekResult([], 16), { found: false, seconds: 0, effectiveAyah: 1 });
});

test('shouldAcceptTimeUpdateDuringSeek guards seeking state and retries dropped seeks', () => {
  assert.equal(
    shouldAcceptTimeUpdateDuringSeek({
      currentTimeSec: 0,
      isSeeking: true,
      pendingSeekActive: true,
      pendingSeekTargetSec: 280.745,
      retriesUsed: 0,
      maxRetries: 3,
    }),
    'ignore'
  );
  assert.equal(
    shouldAcceptTimeUpdateDuringSeek({
      currentTimeSec: 0.2,
      isSeeking: false,
      pendingSeekActive: true,
      pendingSeekTargetSec: 280.745,
      retriesUsed: 0,
      maxRetries: 3,
    }),
    'retry'
  );
  assert.equal(
    shouldAcceptTimeUpdateDuringSeek({
      currentTimeSec: 281.5,
      isSeeking: false,
      pendingSeekActive: true,
      pendingSeekTargetSec: 280.745,
      retriesUsed: 1,
      maxRetries: 3,
    }),
    'accept'
  );
  assert.equal(
    shouldAcceptTimeUpdateDuringSeek({
      currentTimeSec: 0.2,
      isSeeking: false,
      pendingSeekActive: true,
      pendingSeekTargetSec: 280.745,
      retriesUsed: 3,
      maxRetries: 3,
    }),
    'accept'
  );
});

test('resolveFallbackResumeSeconds preserves pending seek target on Opus-to-MP3 error fallback', () => {
  assert.equal(
    resolveFallbackResumeSeconds({
      audioCurrentTime: 0,
      pendingSeekTargetSec: 280.745,
      stateCurrentTime: 280.745,
    }),
    280.745
  );
  assert.equal(
    resolveFallbackResumeSeconds({
      audioCurrentTime: 42.5,
      pendingSeekTargetSec: null,
      stateCurrentTime: 42.0,
    }),
    42.5
  );
  assert.equal(
    resolveFallbackResumeSeconds({
      audioCurrentTime: 0,
      pendingSeekTargetSec: null,
      stateCurrentTime: 19.3,
    }),
    19.3
  );
  assert.equal(
    resolveFallbackResumeSeconds({
      audioCurrentTime: 0,
      pendingSeekTargetSec: null,
      stateCurrentTime: 0,
    }),
    0
  );
});

test('isTimingUrlExactMatch prevents cross-surah and cross-reciter v3 cache collisions', () => {
  const s8Minshawi = 'https://www.mp3quran.net/api/v3/ayat_timing?surah=8&read=112';
  const s8Badr = 'https://www.mp3quran.net/api/v3/ayat_timing?surah=8&read=254';
  const s78Badr = 'https://www.mp3quran.net/api/v3/ayat_timing?surah=78&read=254';
  const s8MinshawiReordered = 'https://www.mp3quran.net/api/v3/ayat_timing?read=112&surah=8';
  const v4S8 = 'https://api.mp3quran.net/v4/recitations/muhammad-minshawi/r1/surahs/8/ayah-timings';
  const v4S78 = 'https://api.mp3quran.net/v4/recitations/muhammad-minshawi/r1/surahs/78/ayah-timings';

  assert.equal(isTimingUrlExactMatch(s8Minshawi, s8Minshawi), true);
  assert.equal(isTimingUrlExactMatch(s8MinshawiReordered, s8Minshawi), true);
  assert.equal(isTimingUrlExactMatch(s78Badr, s8Minshawi), false);
  assert.equal(isTimingUrlExactMatch(s8Badr, s8Minshawi), false);
  assert.equal(isTimingUrlExactMatch(v4S8, v4S8), true);
  assert.equal(isTimingUrlExactMatch(v4S78, v4S8), false);
});

test('isTimingsValidForSurah rejects cross-surah, truncated, and corrupt timing payloads', () => {
  const makeRange = (count: number, includeBasmalah = true) => [
    ...(includeBasmalah ? [{ ayah: 0, start_time: 0, end_time: 3000 }] : []),
    ...Array.from({ length: count }, (_, i) => ({
      ayah: i + 1,
      start_time: (i + 1) * 4000,
      end_time: (i + 1) * 4000 + 3500,
    })),
  ];

  // Valid Surah 8 (75 ayahs) and Surah 112 (4 ayahs)
  assert.equal(isTimingsValidForSurah(makeRange(75), 75), true);
  assert.equal(isTimingsValidForSurah(makeRange(75, false), 75), true);
  assert.equal(isTimingsValidForSurah(makeRange(4), 4), true);

  // Allow at most 1 missing/merged ayah for longer surahs
  assert.equal(isTimingsValidForSurah(makeRange(74), 75), true);

  // Reject cross-surah mismatches (e.g. Surah 78 with 40 ayahs or Surah 2 with 286 ayahs inside Surah 8)
  assert.equal(isTimingsValidForSurah(makeRange(40), 75), false);
  assert.equal(isTimingsValidForSurah(makeRange(286), 75), false);

  // Reject empty or corrupted entries
  assert.equal(isTimingsValidForSurah([], 75), false);
  assert.equal(
    isTimingsValidForSurah(
      [
        { ayah: 1, start_time: 5000, end_time: 2000 },
        { ayah: 2, start_time: 6000, end_time: 8000 },
        { ayah: 3, start_time: 9000, end_time: 11000 },
      ],
      3
    ),
    false
  );
});

