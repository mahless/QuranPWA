export type ReciterId =
  | 'minshawi'
  | 'husary'
  | 'sudais'
  | 'badr_turki'
  | 'maher_muaiqly'
  | 'alafasy';

export type AudioQuality = 'data_saver' | 'standard';
export type AudioFormat = 'opus' | 'mp3';

export interface Reciter {
  id: ReciterId;
  name: string;
  shortName: string;
  rewaya: string;
  style: string;
  readId: number;
  v4Code: string;
  serverBaseUrl: string;
}

export interface AyahTiming {
  ayah: number;
  start_time: number;
  end_time: number;
}

export interface PlaybackRange {
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
  label?: string;
}

export interface AyahTarget {
  surahId: number;
  ayah: number;
}

export const TOTAL_SURAHS = 114;

/**
 * Curated full 114-surah Hafs 'an 'Asim (Murattal) reciters hosted on cdn.mp3quran.net
 * with MP3Quran API v4 ayah timings (and legacy v3 fallback) plus Opus & MP3 streams.
 */
export const RECITERS: readonly Reciter[] = [
  {
    id: 'minshawi',
    name: 'محمد صديق المنشاوي',
    shortName: 'المنشاوي',
    rewaya: 'حفص عن عاصم',
    style: 'مرتل',
    readId: 112,
    v4Code: 'muhammad-minshawi/r1',
    serverBaseUrl: 'https://cdn.mp3quran.net/audio/muhammad-minshawi/r1/',
  },
  {
    id: 'husary',
    name: 'محمود خليل الحصري',
    shortName: 'الحصري',
    rewaya: 'حفص عن عاصم',
    style: 'مرتل',
    readId: 118,
    v4Code: 'mahmoud-husary/r1',
    serverBaseUrl: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/',
  },
  {
    id: 'sudais',
    name: 'عبدالرحمن السديس',
    shortName: 'السديس',
    rewaya: 'حفص عن عاصم',
    style: 'مرتل',
    readId: 54,
    v4Code: 'abdulrahman-sudais/r1',
    serverBaseUrl: 'https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/',
  },
  {
    id: 'maher_muaiqly',
    name: 'ماهر المعيقلي',
    shortName: 'المعيقلي',
    rewaya: 'حفص عن عاصم',
    style: 'مرتل',
    readId: 102,
    v4Code: 'maher-muaiqly/r1',
    serverBaseUrl: 'https://cdn.mp3quran.net/audio/maher-muaiqly/r1/',
  },
  {
    id: 'alafasy',
    name: 'مشاري العفاسي',
    shortName: 'العفاسي',
    rewaya: 'حفص عن عاصم',
    style: 'مرتل',
    readId: 123,
    v4Code: 'mishary-alafasy/r1',
    serverBaseUrl: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/',
  },
  {
    id: 'badr_turki',
    name: 'بدر التركي',
    shortName: 'بدر التركي',
    rewaya: 'حفص عن عاصم',
    style: 'مرتل',
    readId: 254,
    v4Code: 'badr-turki/r1',
    serverBaseUrl: 'https://cdn.mp3quran.net/audio/badr-turki/r1/',
  },
] as const;

export const DEFAULT_RECITER_ID: ReciterId = 'minshawi';
export const DEFAULT_AUDIO_QUALITY: AudioQuality = 'data_saver';

export const AUDIO_QUALITY_OPTIONS: readonly {
  id: AudioQuality;
  label: string;
  subtitle: string;
  formatLabel: string;
}[] = [
  {
    id: 'data_saver',
    label: 'موفّرة للبيانات',
    subtitle: 'حجم أصغر حتى 70%',
    formatLabel: 'Opus',
  },
  {
    id: 'standard',
    label: 'جودة قياسية',
    subtitle: 'توافق شامل لكل الأجهزة',
    formatLabel: 'MP3',
  },
] as const;

export function normalizeAudioQuality(value: unknown): AudioQuality {
  return value === 'standard' ? 'standard' : 'data_saver';
}

let cachedOpusSupport: boolean | null = null;

export function detectOpusSupport(): boolean {
  if (cachedOpusSupport !== null) return cachedOpusSupport;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return false;
  }
  try {
    const audio = document.createElement('audio');
    if (typeof audio.canPlayType !== 'function') {
      cachedOpusSupport = false;
      return false;
    }
    const support = audio.canPlayType('audio/ogg; codecs="opus"');
    cachedOpusSupport = support === 'probably' || support === 'maybe';
    return cachedOpusSupport;
  } catch {
    cachedOpusSupport = false;
    return false;
  }
}

export function resolveEffectiveAudioFormat(
  quality: AudioQuality,
  opusSupported: boolean
): AudioFormat {
  if (quality === 'data_saver' && opusSupported) {
    return 'opus';
  }
  return 'mp3';
}

export function getReciterById(id: string | null | undefined): Reciter {
  const found = RECITERS.find((r) => r.id === id);
  return found ?? RECITERS[0];
}

export function formatSurahNumber(surahId: number): string {
  const safe = Math.max(1, Math.min(TOTAL_SURAHS, Math.floor(surahId)));
  return String(safe).padStart(3, '0');
}

export function buildSurahAudioUrl(
  reciter: Reciter,
  surahId: number,
  format: AudioFormat = 'mp3'
): string {
  const base = reciter.serverBaseUrl.endsWith('/')
    ? reciter.serverBaseUrl
    : `${reciter.serverBaseUrl}/`;
  return `${base}${formatSurahNumber(surahId)}.${format}`;
}

export function buildAyatTimingUrl(reciter: Reciter, surahId: number): string {
  const safe = Math.max(1, Math.min(TOTAL_SURAHS, Math.floor(surahId)));
  return `https://api.mp3quran.net/v4/recitations/${reciter.v4Code}/surahs/${safe}/ayah-timings`;
}

export function buildLegacyAyatTimingUrlV3(reciter: Reciter, surahId: number): string {
  const safe = Math.max(1, Math.min(TOTAL_SURAHS, Math.floor(surahId)));
  return `https://www.mp3quran.net/api/v3/ayat_timing?surah=${safe}&read=${reciter.readId}`;
}

/**
 * Parses both MP3Quran API v4 ayah timings (`{ data: { ayahs: [[ayah, startMs, endMs], ...] } }`)
 * and legacy API v3 arrays (`[{ ayah, start_time, end_time }, ...]`).
 * Consecutive segments with the same ayah number (e.g. a verse split across a breath/pause)
 * are merged into a single contiguous range so seeking and repeat loops never cut off early.
 */
export function parseAyatTimings(raw: unknown): AyahTiming[] {
  let rows: unknown[] | null = null;
  if (Array.isArray(raw)) {
    rows = raw;
  } else if (raw && typeof raw === 'object') {
    const data = (raw as Record<string, unknown>).data;
    if (data && typeof data === 'object' && Array.isArray((data as Record<string, unknown>).ayahs)) {
      rows = (data as Record<string, unknown>).ayahs as unknown[];
    } else if (Array.isArray((raw as Record<string, unknown>).ayahs)) {
      rows = (raw as Record<string, unknown>).ayahs as unknown[];
    }
  }
  if (!rows) return [];

  const parsed: AyahTiming[] = [];
  for (const item of rows) {
    let ayah: number;
    let startTime: number;
    let endTime: number;

    if (Array.isArray(item) && item.length >= 3) {
      ayah = Number(item[0]);
      startTime = Number(item[1]);
      endTime = Number(item[2]);
    } else if (item && typeof item === 'object') {
      const record = item as Record<string, unknown>;
      ayah = Number(record.ayah);
      startTime = Number(record.start_time);
      endTime = Number(record.end_time);
    } else {
      continue;
    }

    if (
      !Number.isFinite(ayah) ||
      ayah < 0 ||
      !Number.isFinite(startTime) ||
      startTime < 0 ||
      !Number.isFinite(endTime) ||
      endTime < startTime
    ) {
      continue;
    }
    parsed.push({
      ayah: Math.floor(ayah),
      start_time: startTime,
      end_time: endTime,
    });
  }

  parsed.sort((a, b) => a.start_time - b.start_time || a.ayah - b.ayah);

  const merged: AyahTiming[] = [];
  for (const entry of parsed) {
    const prev = merged[merged.length - 1];
    if (prev && prev.ayah === entry.ayah) {
      prev.end_time = Math.max(prev.end_time, entry.end_time);
    } else {
      merged.push({ ...entry });
    }
  }
  return merged;
}

/**
 * Resolves the active ayah number at a given playback timestamp in milliseconds.
 * Handles reciters with an explicit ayah 0 (Basmalah) and reciters without it (e.g. Sudais),
 * and keeps the previous ayah active across tiny silence gaps between verses to avoid flicker.
 */
export function resolveActiveAyahFromTime(
  timings: readonly AyahTiming[],
  currentTimeMs: number
): number | null {
  if (!timings.length || !Number.isFinite(currentTimeMs) || currentTimeMs < 0) {
    return null;
  }

  // Exact range match first
  for (let i = 0; i < timings.length; i++) {
    const entry = timings[i];
    if (currentTimeMs >= entry.start_time && currentTimeMs <= entry.end_time) {
      return entry.ayah;
    }
  }

  // Before the first timed ayah (e.g. Sudais reciting Basmalah before ayah 1 starts)
  if (currentTimeMs < timings[0].start_time) {
    return timings[0].ayah === 1 ? 0 : timings[0].ayah;
  }

  // Inside a silence gap between verses: hold the latest started ayah
  let latestStarted: AyahTiming = timings[0];
  for (let i = 1; i < timings.length; i++) {
    if (timings[i].start_time <= currentTimeMs) {
      latestStarted = timings[i];
    } else {
      break;
    }
  }
  return latestStarted.ayah;
}

/**
 * Returns the seek position in seconds for starting playback at a given ayah.
 * Starting at ayah 1 begins at 0s so any opening Basmalah plays naturally.
 */
export function resolveSeekTimeForAyah(
  timings: readonly AyahTiming[],
  ayahNumber: number
): number {
  if (!Number.isFinite(ayahNumber) || ayahNumber <= 1) {
    return 0;
  }
  const target = timings.find((t) => t.ayah === Math.floor(ayahNumber));
  if (!target) return 0;
  return Math.max(0, target.start_time / 1000);
}

export interface SeekResolution {
  found: boolean;
  seconds: number;
  effectiveAyah: number;
}

/**
 * Resolves a seek target honestly: if the requested ayah (> 1) is missing from timings
 * (or timings are empty), reports `found: false` with `effectiveAyah: 1` at `0s` so the UI
 * never highlights a requested verse while reciting from the beginning of the surah.
 */
export function resolveSeekResult(
  timings: readonly AyahTiming[],
  ayahNumber: number
): SeekResolution {
  if (!Number.isFinite(ayahNumber) || ayahNumber <= 1) {
    return { found: true, seconds: 0, effectiveAyah: 1 };
  }
  const normalized = Math.floor(ayahNumber);
  const target = timings.find((t) => t.ayah === normalized);
  if (!target) {
    return { found: false, seconds: 0, effectiveAyah: 1 };
  }
  return {
    found: true,
    seconds: Math.max(0, target.start_time / 1000),
    effectiveAyah: normalized,
  };
}

export type TimeUpdateSeekDecision = 'accept' | 'ignore' | 'retry';

/**
 * Guards `timeupdate` events while a programmatic ayah seek is settling so premature `0:00`
 * events never overwrite the active verse highlight and dropped seeks can be retried.
 */
export function shouldAcceptTimeUpdateDuringSeek(input: {
  currentTimeSec: number;
  isSeeking: boolean;
  pendingSeekActive: boolean;
  pendingSeekTargetSec: number;
  retriesUsed: number;
  maxRetries: number;
  toleranceSec?: number;
}): TimeUpdateSeekDecision {
  const {
    currentTimeSec,
    isSeeking,
    pendingSeekActive,
    pendingSeekTargetSec,
    retriesUsed,
    maxRetries,
    toleranceSec = 2,
  } = input;

  if (isSeeking) return 'ignore';
  if (!pendingSeekActive) return 'accept';

  const safeCurrent = Number.isFinite(currentTimeSec) ? currentTimeSec : 0;
  const diff = Math.abs(safeCurrent - pendingSeekTargetSec);
  if (diff <= toleranceSec) {
    return 'accept';
  }
  if (retriesUsed < maxRetries) {
    return 'retry';
  }
  return 'accept';
}

/**
 * Chooses the safest resume timestamp when falling back from Opus to MP3 on error.
 * Avoids resetting to `0` when an error fires mid-seek before `audio.currentTime` updates.
 */
export function resolveFallbackResumeSeconds(input: {
  audioCurrentTime: number;
  pendingSeekTargetSec: number | null;
  stateCurrentTime: number;
}): number {
  const { audioCurrentTime, pendingSeekTargetSec, stateCurrentTime } = input;
  if (pendingSeekTargetSec !== null && Number.isFinite(pendingSeekTargetSec) && pendingSeekTargetSec > 0) {
    return pendingSeekTargetSec;
  }
  if (Number.isFinite(audioCurrentTime) && audioCurrentTime > 0) {
    return audioCurrentTime;
  }
  if (Number.isFinite(stateCurrentTime) && stateCurrentTime > 0) {
    return stateCurrentTime;
  }
  return 0;
}

/**
 * Ensures a cached ayah-timing response URL strictly matches the requested surah and reciter
 * (including query parameters such as `?surah=8&read=112` on MP3Quran v3 URLs).
 */
export function isTimingUrlExactMatch(cachedUrl: string, expectedUrl: string): boolean {
  if (!cachedUrl || !expectedUrl) return false;
  if (cachedUrl === expectedUrl) return true;
  try {
    const a = new URL(cachedUrl);
    const b = new URL(expectedUrl);
    if (a.origin !== b.origin || a.pathname !== b.pathname) return false;
    const surahA = a.searchParams.get('surah');
    const surahB = b.searchParams.get('surah');
    const readA = a.searchParams.get('read');
    const readB = b.searchParams.get('read');
    return surahA === surahB && readA === readB;
  } catch {
    return false;
  }
}

/**
 * Validates that parsed timings structurally belong to the expected surah by verifying
 * verse numbers stay within bounds (1..expectedVerseCount) and cover the full surah.
 * Protects against stale, corrupted, or cross-surah timing payloads ever poisoning playback.
 */
export function isTimingsValidForSurah(
  timings: readonly AyahTiming[],
  expectedVerseCount: number
): boolean {
  if (!timings.length) return false;
  if (!Number.isFinite(expectedVerseCount) || expectedVerseCount <= 0) return true;

  const expected = Math.floor(expectedVerseCount);
  const seen = new Set<number>();
  let maxAyah = 0;

  for (const entry of timings) {
    if (!Number.isFinite(entry.ayah) || !Number.isFinite(entry.start_time) || !Number.isFinite(entry.end_time)) {
      return false;
    }
    if (entry.ayah < 0 || entry.start_time < 0 || entry.end_time < entry.start_time) {
      return false;
    }
    if (entry.ayah === 0) continue; // Basmalah
    if (entry.ayah > expected) {
      return false; // Definitely belongs to a longer surah
    }
    seen.add(entry.ayah);
    if (entry.ayah > maxAyah) {
      maxAyah = entry.ayah;
    }
  }

  // Allow at most 1 merged/missing verse in legacy timing files while rejecting cross-surah payloads
  const minRequired = expected <= 3 ? expected : expected - 1;
  return maxAyah >= minRequired && seen.size >= minRequired;
}

/**
 * Checks whether playback has reached or passed the end boundary of a range (e.g. Wird).
 */
export function isPastRangeEnd(
  timings: readonly AyahTiming[],
  currentTimeMs: number,
  surahId: number,
  range: PlaybackRange | null
): boolean {
  if (!range || surahId !== range.endSurah) return false;
  const endEntry = timings.find((t) => t.ayah === range.endAyah);
  if (!endEntry) return false;
  return currentTimeMs >= endEntry.end_time;
}

export function getNextSurahInRange(
  currentSurahId: number,
  range: PlaybackRange | null
): number | null {
  const maxSurah = range ? Math.min(TOTAL_SURAHS, range.endSurah) : TOTAL_SURAHS;
  if (currentSurahId >= maxSurah) return null;
  return currentSurahId + 1;
}

export function getPrevSurahInRange(
  currentSurahId: number,
  range: PlaybackRange | null
): number | null {
  const minSurah = range ? Math.max(1, range.startSurah) : 1;
  if (currentSurahId <= minSurah) return null;
  return currentSurahId - 1;
}

export function getNextAyahTarget(
  surahId: number,
  currentAyah: number,
  surahVerseCount: number,
  range: PlaybackRange | null
): AyahTarget | null {
  const maxAyahInThisSurah =
    range && surahId === range.endSurah
      ? Math.min(surahVerseCount, range.endAyah)
      : surahVerseCount;

  const baseAyah = currentAyah <= 0 ? 1 : currentAyah;
  if (baseAyah < maxAyahInThisSurah) {
    return { surahId, ayah: baseAyah + 1 };
  }

  const nextSurah = getNextSurahInRange(surahId, range);
  if (nextSurah !== null) {
    const startAyah = range && nextSurah === range.startSurah ? Math.max(1, range.startAyah) : 1;
    return { surahId: nextSurah, ayah: startAyah };
  }

  return null;
}

export function getPrevAyahTarget(
  surahId: number,
  currentAyah: number,
  range: PlaybackRange | null,
  getSurahVerseCount: (id: number) => number
): AyahTarget | null {
  const minAyahInThisSurah =
    range && surahId === range.startSurah ? Math.max(1, range.startAyah) : 1;

  if (currentAyah > minAyahInThisSurah) {
    return { surahId, ayah: currentAyah - 1 };
  }

  const prevSurah = getPrevSurahInRange(surahId, range);
  if (prevSurah !== null) {
    const prevCount = getSurahVerseCount(prevSurah);
    const endAyah =
      range && prevSurah === range.endSurah ? Math.min(prevCount, range.endAyah) : prevCount;
    return { surahId: prevSurah, ayah: Math.max(1, endAyah) };
  }

  return { surahId, ayah: minAyahInThisSurah };
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const totalSeconds = Math.floor(seconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

// ---------- Phase 2: Speed, Repeat, Sleep Timer & Offline Helpers ----------

export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5] as const;
export type PlaybackRate = (typeof PLAYBACK_RATES)[number];

export function clampPlaybackRate(rate: number): PlaybackRate {
  if (!Number.isFinite(rate)) return 1;
  let closest: PlaybackRate = 1;
  let minDiff = Infinity;
  for (const preset of PLAYBACK_RATES) {
    const diff = Math.abs(rate - preset);
    if (diff < minDiff) {
      minDiff = diff;
      closest = preset;
    }
  }
  return closest;
}

export type RepeatMode = 'none' | 'ayah' | 'range' | 'surah';

export interface RepeatRange {
  fromAyah: number;
  toAyah: number;
}

export const REPEAT_COUNT_OPTIONS = [2, 3, 5, 0] as const; // 0 = infinite

export function normalizeRepeatRange(
  fromAyah: number,
  toAyah: number,
  surahVerseCount: number
): RepeatRange {
  const maxV = Math.max(1, Math.floor(surahVerseCount));
  const a = Math.max(1, Math.min(maxV, Math.floor(fromAyah)));
  const b = Math.max(1, Math.min(maxV, Math.floor(toAyah)));
  return a <= b ? { fromAyah: a, toAyah: b } : { fromAyah: b, toAyah: a };
}

export interface RepeatEvaluationInput {
  mode: RepeatMode;
  timings: readonly AyahTiming[];
  currentTimeMs: number;
  activeAyah: number | null;
  repeatRange: RepeatRange | null;
  /** Remaining extra plays (0 = infinite when repeatLimit === 0, or exhausted when repeatLimit > 0) */
  repeatRemaining: number;
  /** Total configured repeats (0 = infinite, >0 = finite) */
  repeatLimit: number;
}

export interface RepeatEvaluationResult {
  action: 'none' | 'seek' | 'stop';
  seekSeconds?: number;
  nextRemaining?: number;
  targetAyah?: number;
}

/**
 * Evaluates whether playback has hit the end boundary of the active ayah or repeat range.
 * Uses a tiny 60ms tolerance so HTMLAudio timeupdate events reliably catch boundaries.
 */
export function evaluateRepeatBoundary(input: RepeatEvaluationInput): RepeatEvaluationResult {
  const { mode, timings, currentTimeMs, activeAyah, repeatRange, repeatRemaining, repeatLimit } = input;
  if (mode === 'none' || mode === 'surah' || !timings.length) {
    return { action: 'none' };
  }

  let startAyah: number;
  let endAyah: number;

  if (mode === 'ayah') {
    if (activeAyah === null || activeAyah < 1) return { action: 'none' };
    startAyah = activeAyah;
    endAyah = activeAyah;
  } else {
    if (!repeatRange) return { action: 'none' };
    startAyah = Math.min(repeatRange.fromAyah, repeatRange.toAyah);
    endAyah = Math.max(repeatRange.fromAyah, repeatRange.toAyah);
  }

  const startEntry = timings.find((t) => t.ayah === startAyah);
  const endEntry = timings.find((t) => t.ayah === endAyah);
  if (!startEntry || !endEntry) return { action: 'none' };

  const toleranceMs = 60;
  if (currentTimeMs < endEntry.end_time - toleranceMs) {
    return { action: 'none' };
  }

  const seekSeconds = Math.max(0, startEntry.start_time / 1000);

  // Infinite repeat
  if (repeatLimit === 0) {
    return { action: 'seek', seekSeconds, nextRemaining: 0, targetAyah: startAyah };
  }

  // Finite repeat
  if (repeatRemaining > 1) {
    return {
      action: 'seek',
      seekSeconds,
      nextRemaining: repeatRemaining - 1,
      targetAyah: startAyah,
    };
  }

  return { action: 'none' };
}

export type SleepTimerMode = 'off' | 'minutes' | 'end_of_surah';

export const SLEEP_TIMER_PRESETS = [10, 15, 30, 45, 60] as const;

export function formatSleepCountdown(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '0:00';
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export const AUDIO_OFFLINE_CACHE_NAME = 'quran-audio-v1';

export function buildDownloadedAudioKey(reciterId: ReciterId, surahId: number): string {
  return `${reciterId}:${surahId}`;
}

export function formatBytesArabic(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 ك.ب';
  const kb = bytes / 1024;
  if (kb < 1024) {
    return `${Math.max(1, Math.round(kb))} ك.ب`;
  }
  const mb = kb / 1024;
  if (mb < 10) {
    return `${mb.toFixed(1)} م.ب`;
  }
  return `${Math.round(mb)} م.ب`;
}

