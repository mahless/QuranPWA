import surahsData from '../data/surahs.json';
import {
  AUDIO_OFFLINE_CACHE_NAME,
  AudioFormat,
  AyahTiming,
  ReciterId,
  buildAyatTimingUrl,
  buildDownloadedAudioKey,
  buildLegacyAyatTimingUrlV3,
  buildSurahAudioUrl,
  getReciterById,
  isTimingUrlExactMatch,
  isTimingsValidForSurah,
  parseAyatTimings,
} from '../utils/quranAudioUtils';

export interface DownloadedSurahRecord {
  key: string;
  reciterId: ReciterId;
  surahId: number;
  bytes: number;
  downloadedAt: number;
  audioUrl: string;
  timingUrl: string;
  /** Optional for backwards compatibility with legacy MP3 records downloaded before API v4 */
  format?: AudioFormat;
}

const surahsVerseCountMap = new Map<number, number>(
  (surahsData as Array<{ number: number; versesCount: number }>).map((s) => [s.number, s.versesCount])
);

function getExpectedVerseCount(surahId: number): number {
  return surahsVerseCountMap.get(surahId) ?? 0;
}

const METADATA_STORAGE_KEY = 'quran-audio-downloads-v1';

export function loadDownloadedMetadata(): Record<string, DownloadedSurahRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(METADATA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, DownloadedSurahRecord>;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function saveDownloadedMetadata(records: Record<string, DownloadedSurahRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(METADATA_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function isAudioCacheSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function getCachedSurahBlobUrl(
  reciterId: ReciterId,
  surahId: number
): Promise<{ url: string; format: AudioFormat } | null> {
  if (!isAudioCacheSupported()) return null;
  const reciter = getReciterById(reciterId);
  const key = buildDownloadedAudioKey(reciterId, surahId);
  const record = loadDownloadedMetadata()[key];

  const candidates: Array<{ url: string; format: AudioFormat }> = [];
  if (record?.audioUrl) {
    const fmt: AudioFormat =
      record.format ?? (record.audioUrl.endsWith('.opus') ? 'opus' : 'mp3');
    candidates.push({ url: record.audioUrl, format: fmt });
  }
  const opusUrl = buildSurahAudioUrl(reciter, surahId, 'opus');
  const mp3Url = buildSurahAudioUrl(reciter, surahId, 'mp3');
  if (!candidates.some((c) => c.url === opusUrl)) {
    candidates.push({ url: opusUrl, format: 'opus' });
  }
  if (!candidates.some((c) => c.url === mp3Url)) {
    candidates.push({ url: mp3Url, format: 'mp3' });
  }

  try {
    const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
    for (const candidate of candidates) {
      const match = await cache.match(candidate.url, { ignoreVary: true });
      if (match) {
        const rawBlob = await match.blob();
        if (rawBlob.size === 0) continue;
        const expectedType =
          rawBlob.type && rawBlob.type !== 'application/octet-stream'
            ? rawBlob.type
            : candidate.format === 'opus'
              ? 'audio/ogg'
              : 'audio/mpeg';
        const blob =
          rawBlob.type === expectedType ? rawBlob : rawBlob.slice(0, rawBlob.size, expectedType);
        return { url: URL.createObjectURL(blob), format: candidate.format };
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function getCachedAyatTimings(
  reciterId: ReciterId,
  surahId: number,
  expectedVerseCount = 0
): Promise<AyahTiming[] | null> {
  if (!isAudioCacheSupported()) return null;
  const reciter = getReciterById(reciterId);
  const key = buildDownloadedAudioKey(reciterId, surahId);
  const record = loadDownloadedMetadata()[key];

  const urls = Array.from(
    new Set([
      ...(record?.timingUrl ? [record.timingUrl] : []),
      buildAyatTimingUrl(reciter, surahId),
      buildLegacyAyatTimingUrlV3(reciter, surahId),
    ])
  );

  try {
    const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
    for (const url of urls) {
      // Never pass ignoreSearch:true here — v3 timing URLs distinguish surah & reciter
      // exclusively via query parameters (?surah=X&read=Y).
      const match = await cache.match(url, { ignoreVary: true });
      if (!match) continue;
      if (match.url && !isTimingUrlExactMatch(match.url, url)) continue;
      try {
        const data = await match.json();
        const parsed = parseAyatTimings(data);
        if (parsed.length > 0 && isTimingsValidForSurah(parsed, expectedVerseCount)) {
          return parsed;
        }
      } catch {
        // Ignore corrupt timing entry and try fallback URL
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifies localStorage metadata against the real Cache API entries so the UI
 * never reports a surah as downloaded if the browser evicted its cache.
 */
export async function reconcileDownloadedRecords(): Promise<Record<string, DownloadedSurahRecord>> {
  const stored = loadDownloadedMetadata();
  if (!isAudioCacheSupported()) return {};

  try {
    const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
    const verified: Record<string, DownloadedSurahRecord> = {};
    let changed = false;

    await Promise.all(
      Object.entries(stored).map(async ([key, record]) => {
        if (!record?.audioUrl) {
          changed = true;
          return;
        }
        const exists = await cache.match(record.audioUrl, { ignoreVary: true });
        if (exists) {
          verified[key] = record;
        } else {
          changed = true;
        }
      })
    );

    if (changed) {
      saveDownloadedMetadata(verified);
    }
    return verified;
  } catch {
    return stored;
  }
}

async function fetchAudioWithFormatFallback(
  reciterId: ReciterId,
  surahId: number,
  preferredFormat: AudioFormat,
  signal?: AbortSignal
): Promise<{ response: Response; audioUrl: string; format: AudioFormat }> {
  const reciter = getReciterById(reciterId);
  const primaryUrl = buildSurahAudioUrl(reciter, surahId, preferredFormat);
  const primaryResponse = await fetch(primaryUrl, { signal });
  if (primaryResponse.ok) {
    return { response: primaryResponse, audioUrl: primaryUrl, format: preferredFormat };
  }

  if (preferredFormat === 'opus') {
    const fallbackUrl = buildSurahAudioUrl(reciter, surahId, 'mp3');
    const fallbackResponse = await fetch(fallbackUrl, { signal });
    if (fallbackResponse.ok) {
      return { response: fallbackResponse, audioUrl: fallbackUrl, format: 'mp3' };
    }
  }

  throw new Error('تعذر تحميل ملف السورة الصوتي. يرجى المحاولة لاحقاً.');
}

async function fetchAndCacheBestTimings(
  cache: Cache,
  reciterId: ReciterId,
  surahId: number,
  expectedVerseCount = 0,
  signal?: AbortSignal
): Promise<string> {
  const reciter = getReciterById(reciterId);
  const v4Url = buildAyatTimingUrl(reciter, surahId);
  const v3Url = buildLegacyAyatTimingUrlV3(reciter, surahId);

  for (const url of [v4Url, v3Url]) {
    try {
      const response = await fetch(url, { signal });
      if (!response.ok) continue;
      const cloned = response.clone();
      const data = await response.json();
      const parsed = parseAyatTimings(data);
      if (parsed.length > 0 && isTimingsValidForSurah(parsed, expectedVerseCount)) {
        await cache.put(url, cloned);
        return url;
      }
    } catch {
      // Try next timing source
    }
  }
  return v4Url;
}

export async function downloadSurahForOffline(
  reciterId: ReciterId,
  surahId: number,
  options: {
    format?: AudioFormat;
    signal?: AbortSignal;
    onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
  } = {}
): Promise<DownloadedSurahRecord> {
  if (!isAudioCacheSupported()) {
    throw new Error('المتصفح الحالي لا يدعم حفظ التلاوات للاستماع بدون إنترنت.');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('يلزم توفر اتصال بالإنترنت لتحميل السورة.');
  }

  const key = buildDownloadedAudioKey(reciterId, surahId);
  const preferredFormat: AudioFormat = options.format ?? 'mp3';
  const { response: audioResponse, audioUrl, format } = await fetchAudioWithFormatFallback(
    reciterId,
    surahId,
    preferredFormat,
    options.signal
  );

  const contentLengthHeader = audioResponse.headers.get('content-length');
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;
  const fallbackContentType = format === 'opus' ? 'audio/ogg' : 'audio/mpeg';

  let finalBlob: Blob;
  if (audioResponse.body && typeof audioResponse.body.getReader === 'function') {
    const reader = audioResponse.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        if (options.onProgress) {
          const pct = totalBytes > 0 ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100)) : 50;
          options.onProgress(pct, loadedBytes, totalBytes);
        }
      }
    }

    const contentType = audioResponse.headers.get('content-type') || fallbackContentType;
    finalBlob = new Blob(chunks as BlobPart[], { type: contentType });
  } else {
    finalBlob = await audioResponse.blob();
  }

  if (finalBlob.size === 0) {
    throw new Error('تعذر حفظ ملف السورة الصوتي لأنه فارغ. يرجى المحاولة مرة أخرى.');
  }

  const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);

  // Remove any previously cached copy of a different format for the same reciter+surah
  const current = loadDownloadedMetadata();
  const previousRecord = current[key];
  if (previousRecord?.audioUrl && previousRecord.audioUrl !== audioUrl) {
    try {
      await cache.delete(previousRecord.audioUrl);
    } catch {
      // Ignore cleanup errors
    }
  }

  await cache.put(
    audioUrl,
    new Response(finalBlob, {
      status: 200,
      headers: {
        'Content-Type': finalBlob.type || fallbackContentType,
        'Content-Length': String(finalBlob.size),
      },
    })
  );

  // Cache v4 ayah timings (with v3 fallback) alongside audio for exact offline highlighting
  const timingUrl = await fetchAndCacheBestTimings(
    cache,
    reciterId,
    surahId,
    getExpectedVerseCount(surahId),
    options.signal
  );

  options.onProgress?.(100, finalBlob.size, finalBlob.size);

  const record: DownloadedSurahRecord = {
    key,
    reciterId,
    surahId,
    bytes: finalBlob.size,
    downloadedAt: Date.now(),
    audioUrl,
    timingUrl,
    format,
  };

  current[key] = record;
  saveDownloadedMetadata(current);
  return record;
}

export async function removeDownloadedSurah(
  reciterId: ReciterId,
  surahId: number
): Promise<Record<string, DownloadedSurahRecord>> {
  const key = buildDownloadedAudioKey(reciterId, surahId);
  const current = loadDownloadedMetadata();
  const record = current[key];

  if (isAudioCacheSupported()) {
    try {
      const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
      const reciter = getReciterById(reciterId);
      const urls = new Set<string>([
        buildSurahAudioUrl(reciter, surahId, 'opus'),
        buildSurahAudioUrl(reciter, surahId, 'mp3'),
        buildAyatTimingUrl(reciter, surahId),
        buildLegacyAyatTimingUrlV3(reciter, surahId),
      ]);
      if (record?.audioUrl) urls.add(record.audioUrl);
      if (record?.timingUrl) urls.add(record.timingUrl);
      await Promise.all([...urls].map((u) => cache.delete(u)));
    } catch {
      // Ignore cache delete errors
    }
  }

  delete current[key];
  saveDownloadedMetadata(current);
  return { ...current };
}

export async function removeDownloadedReciter(
  reciterId: ReciterId
): Promise<Record<string, DownloadedSurahRecord>> {
  const current = loadDownloadedMetadata();
  const matching = Object.values(current).filter((record) => record.reciterId === reciterId);

  if (matching.length === 0) return { ...current };

  if (isAudioCacheSupported()) {
    try {
      const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
      const reciter = getReciterById(reciterId);
      const urls = new Set<string>();
      for (const record of matching) {
        urls.add(record.audioUrl);
        if (record.timingUrl) urls.add(record.timingUrl);
        urls.add(buildSurahAudioUrl(reciter, record.surahId, 'opus'));
        urls.add(buildSurahAudioUrl(reciter, record.surahId, 'mp3'));
        urls.add(buildAyatTimingUrl(reciter, record.surahId));
        urls.add(buildLegacyAyatTimingUrlV3(reciter, record.surahId));
      }
      await Promise.all([...urls].map((u) => cache.delete(u)));
    } catch {
      // Ignore cache delete errors
    }
  }

  for (const record of matching) {
    delete current[record.key];
  }
  saveDownloadedMetadata(current);
  return { ...current };
}

export async function clearAllDownloadedSurahs(): Promise<void> {
  if (isAudioCacheSupported()) {
    try {
      await window.caches.delete(AUDIO_OFFLINE_CACHE_NAME);
    } catch {
      // Ignore cache delete errors
    }
  }
  saveDownloadedMetadata({});
}

const audioSizeCache = new Map<string, number>();

export async function estimateSurahAudioBytes(
  reciterId: ReciterId,
  surahId: number,
  format: AudioFormat
): Promise<number | null> {
  const cacheKey = `${reciterId}:${surahId}:${format}`;
  const cached = audioSizeCache.get(cacheKey);
  if (cached !== undefined) return cached;

  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const reciter = getReciterById(reciterId);
  const url = buildSurahAudioUrl(reciter, surahId, format);
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
    if (!response.ok) return null;
    const len = Number(response.headers.get('content-length') || 0);
    if (Number.isFinite(len) && len > 0) {
      audioSizeCache.set(cacheKey, len);
      return len;
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}
