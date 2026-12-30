import {
  AUDIO_OFFLINE_CACHE_NAME,
  AyahTiming,
  ReciterId,
  buildAyatTimingUrl,
  buildDownloadedAudioKey,
  buildSurahAudioUrl,
  getReciterById,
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
): Promise<string | null> {
  if (!isAudioCacheSupported()) return null;
  const reciter = getReciterById(reciterId);
  const audioUrl = buildSurahAudioUrl(reciter, surahId);
  try {
    const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
    const match = await cache.match(audioUrl);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function getCachedAyatTimings(
  reciterId: ReciterId,
  surahId: number
): Promise<AyahTiming[] | null> {
  if (!isAudioCacheSupported()) return null;
  const reciter = getReciterById(reciterId);
  const timingUrl = buildAyatTimingUrl(reciter, surahId);
  try {
    const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
    const match = await cache.match(timingUrl);
    if (!match) return null;
    const data = await match.json();
    const parsed = parseAyatTimings(data);
    return parsed.length > 0 ? parsed : null;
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
        const exists = await cache.match(record.audioUrl);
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

export async function downloadSurahForOffline(
  reciterId: ReciterId,
  surahId: number,
  options: {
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

  const reciter = getReciterById(reciterId);
  const audioUrl = buildSurahAudioUrl(reciter, surahId);
  const timingUrl = buildAyatTimingUrl(reciter, surahId);
  const key = buildDownloadedAudioKey(reciterId, surahId);

  const audioResponse = await fetch(audioUrl, { signal: options.signal });
  if (!audioResponse.ok) {
    throw new Error('تعذر تحميل ملف السورة الصوتي. يرجى المحاولة لاحقاً.');
  }

  const contentLengthHeader = audioResponse.headers.get('content-length');
  const totalBytes = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;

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

    const contentType = audioResponse.headers.get('content-type') || 'audio/mpeg';
    finalBlob = new Blob(chunks as BlobPart[], { type: contentType });
  } else {
    finalBlob = await audioResponse.blob();
  }

  const cache = await window.caches.open(AUDIO_OFFLINE_CACHE_NAME);
  await cache.put(
    audioUrl,
    new Response(finalBlob, {
      status: 200,
      headers: {
        'Content-Type': finalBlob.type || 'audio/mpeg',
        'Content-Length': String(finalBlob.size),
      },
    })
  );

  // Cache ayat_timing JSON best-effort alongside the MP3 so offline highlighting works too
  try {
    const timingResponse = await fetch(timingUrl, { signal: options.signal });
    if (timingResponse.ok) {
      await cache.put(timingUrl, timingResponse.clone());
    }
  } catch {
    // Timing JSON is optional; audio remains playable offline
  }

  options.onProgress?.(100, finalBlob.size, finalBlob.size);

  const record: DownloadedSurahRecord = {
    key,
    reciterId,
    surahId,
    bytes: finalBlob.size,
    downloadedAt: Date.now(),
    audioUrl,
    timingUrl,
  };

  const current = loadDownloadedMetadata();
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
      await Promise.all([
        cache.delete(record?.audioUrl ?? buildSurahAudioUrl(reciter, surahId)),
        cache.delete(record?.timingUrl ?? buildAyatTimingUrl(reciter, surahId)),
      ]);
    } catch {
      // Ignore cache delete errors
    }
  }

  delete current[key];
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
