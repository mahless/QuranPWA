import surahsData from '../data/surahs.json';
import { useAudioStore } from '../store/useAudioStore';
import {
  AudioFormat,
  AudioQuality,
  AyahTiming,
  PlaybackRange,
  PlaybackRate,
  ReciterId,
  RepeatMode,
  RepeatRange,
  buildAyatTimingUrl,
  buildDownloadedAudioKey,
  buildLegacyAyatTimingUrlV3,
  buildSurahAudioUrl,
  clampPlaybackRate,
  detectOpusSupport,
  evaluateRepeatBoundary,
  getNextAyahTarget,
  getNextSurahInRange,
  getPrevAyahTarget,
  getReciterById,
  isPastRangeEnd,
  isTimingsValidForSurah,
  normalizeRepeatRange,
  parseAyatTimings,
  resolveActiveAyahFromTime,
  resolveEffectiveAudioFormat,
  resolveFallbackResumeSeconds,
  resolveSeekResult,
  resolveSeekTimeForAyah,
  shouldAcceptTimeUpdateDuringSeek,
} from '../utils/quranAudioUtils';
import {
  clearAllDownloadedSurahs,
  downloadSurahForOffline,
  getCachedAyatTimings,
  getCachedSurahBlobUrl,
  reconcileDownloadedRecords,
  removeDownloadedSurah,
} from './quranAudioOffline';
import {
  buildOfflineUnavailableMessage,
  getOfflineReciterLookupOrder,
} from '../utils/bulkDownloadUtils';

interface SurahMeta {
  number: number;
  name: string;
  versesCount: number;
}

const surahsList = surahsData as SurahMeta[];

function getSurahMeta(surahId: number): SurahMeta | undefined {
  return surahsList.find((s) => s.number === surahId);
}

function getSurahVerseCount(surahId: number): number {
  return getSurahMeta(surahId)?.versesCount ?? 0;
}

const timingCache = new Map<string, AyahTiming[]>();
const timingRequests = new Map<string, Promise<AyahTiming[]>>();

async function fetchTimingsJson(url: string, timeoutMs = 8000): Promise<AyahTiming[]> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) return [];
    const data = await response.json();
    return parseAyatTimings(data);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function fetchAyatTimings(
  reciterId: ReciterId,
  surahId: number
): Promise<AyahTiming[]> {
  const reciter = getReciterById(reciterId);
  const cacheKey = `${reciter.v4Code}:${surahId}`;
  const cached = timingCache.get(cacheKey);
  if (cached) return cached;

  const inflight = timingRequests.get(cacheKey);
  if (inflight) return inflight;

  const v4Url = buildAyatTimingUrl(reciter, surahId);
  const v3Url = buildLegacyAyatTimingUrlV3(reciter, surahId);

  const expectedVerseCount = getSurahVerseCount(surahId);

  const promise = (async () => {
    try {
      // Try offline Cache API first so offline playback keeps exact ayah sync
      const offlineTimings = await getCachedAyatTimings(reciterId, surahId, expectedVerseCount);
      if (offlineTimings && offlineTimings.length > 0) {
        timingCache.set(cacheKey, offlineTimings);
        return offlineTimings;
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return [];
      }

      // Primary: MP3Quran API v4 ayah timings, fallback: legacy v3 timings
      let parsed: AyahTiming[] = [];
      for (const url of [v4Url, v3Url]) {
        try {
          const candidate = await fetchTimingsJson(url, 8000);
          if (candidate.length > 0 && isTimingsValidForSurah(candidate, expectedVerseCount)) {
            parsed = candidate;
            break;
          }
        } catch {
          // Try next timing source
        }
      }

      if (parsed.length > 0) {
        timingCache.set(cacheKey, parsed);
      }
      return parsed;
    } catch {
      return [];
    } finally {
      timingRequests.delete(cacheKey);
    }
  })();

  timingRequests.set(cacheKey, promise);
  return promise;
}

class QuranAudioController {
  private audio: HTMLAudioElement | null = null;
  private activeLoadToken = 0;
  private activeBlobUrl: string | null = null;
  private activeSourceKey: string | null = null;
  private lastTrackedAyah: number | null = null;
  private listenersBound = false;
  private mediaHandlersBound = false;
  private lastRangeStopKey: string | null = null;
  private preloadedTimingKey: string | null = null;
  private lastRepeatSeekTs = 0;
  private sleepTimerTimeoutId: number | null = null;
  private downloadAbortController: AbortController | null = null;
  private downloadsReconciled = false;
  private shouldShowLoadingOnLoad = true;
  private activeFormat: AudioFormat = 'mp3';
  private fallbackAttemptedForToken: number | null = null;
  private pendingSeek: {
    token: number;
    targetSec: number;
    targetAyah: number;
    retries: number;
    maxRetries: number;
  } | null = null;
  private pendingSeekCleanup: (() => void) | null = null;

  private clearPendingSeek() {
    if (this.pendingSeekCleanup) {
      this.pendingSeekCleanup();
      this.pendingSeekCleanup = null;
    }
    this.pendingSeek = null;
  }

  private tryAssignCurrentTime(audio: HTMLAudioElement, targetSec: number): boolean {
    const safeTarget =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? Math.max(0, Math.min(targetSec, Math.max(0, audio.duration - 0.1)))
        : Math.max(0, targetSec);
    try {
      audio.currentTime = safeTarget;
      return true;
    } catch {
      return false;
    }
  }

  private applySeekWhenReady(
    audio: HTMLAudioElement,
    targetSec: number,
    targetAyah: number,
    token: number,
    autoPlay: boolean,
    awaitFreshMetadata: boolean
  ): void {
    this.clearPendingSeek();

    const safeTarget = Math.max(0, targetSec);
    this.pendingSeek = {
      token,
      targetSec: safeTarget,
      targetAyah,
      retries: 0,
      maxRetries: 3,
    };

    let playStarted = false;
    let appliedAtLeastOnce = false;

    const cleanup = () => {
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('canplay', onVerify);
      audio.removeEventListener('playing', onVerify);
      audio.removeEventListener('seeked', onVerify);
      if (this.pendingSeekCleanup === cleanup) {
        this.pendingSeekCleanup = null;
      }
    };
    this.pendingSeekCleanup = cleanup;

    const syncHonestAyahFromAudio = () => {
      const latest = useAudioStore.getState();
      const actualSec = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const actualAyah =
        latest.timings.length > 0
          ? resolveActiveAyahFromTime(latest.timings, actualSec * 1000)
          : latest.currentAyah;
      if (actualAyah !== null) {
        this.lastTrackedAyah = actualAyah;
      }
      latest.patchPlayback({
        currentTime: actualSec,
        ...(actualAyah !== null ? { currentAyah: actualAyah } : {}),
      });
      this.updateMediaMetadata();
    };

    const startPlayIfNeeded = () => {
      if (!autoPlay || playStarted || this.activeLoadToken !== token) return;
      playStarted = true;
      void audio.play().catch(() => {
        if (this.activeLoadToken === token) {
          useAudioStore.getState().patchPlayback({ isPlaying: false, isLoading: false });
        }
      });
    };

    const applySeek = () => {
      if (this.activeLoadToken !== token || !this.pendingSeek || this.pendingSeek.token !== token) {
        return;
      }
      const assigned = this.tryAssignCurrentTime(audio, safeTarget);
      appliedAtLeastOnce = assigned || appliedAtLeastOnce;
      audio.playbackRate = useAudioStore.getState().playbackRate;
      const effectiveTarget =
        Number.isFinite(audio.duration) && audio.duration > 0
          ? Math.max(0, Math.min(safeTarget, Math.max(0, audio.duration - 0.1)))
          : safeTarget;
      this.pendingSeek.targetSec = effectiveTarget;
      useAudioStore.getState().patchPlayback({
        currentAyah: targetAyah,
        currentTime: effectiveTarget,
      });
      this.lastTrackedAyah = targetAyah;
      this.updateMediaMetadata();
      if (autoPlay) {
        startPlayIfNeeded();
      } else {
        useAudioStore.getState().patchPlayback({ isLoading: false });
      }
    };

    const onLoadedMetadata = () => {
      if (this.activeLoadToken !== token) {
        this.clearPendingSeek();
        return;
      }
      applySeek();
    };

    const onVerify = () => {
      if (this.activeLoadToken !== token || !this.pendingSeek || this.pendingSeek.token !== token) {
        cleanup();
        return;
      }
      if (audio.readyState < 1) return;
      if (!appliedAtLeastOnce) {
        applySeek();
        return;
      }
      if (audio.seeking) return;

      const actualSec = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const diff = Math.abs(actualSec - this.pendingSeek.targetSec);
      if (diff <= 2) {
        this.clearPendingSeek();
        syncHonestAyahFromAudio();
        return;
      }
      if (this.pendingSeek.retries < this.pendingSeek.maxRetries) {
        this.pendingSeek.retries += 1;
        this.tryAssignCurrentTime(audio, this.pendingSeek.targetSec);
        return;
      }
      // Exhausted retries: stay honest with the actual decoded audio position
      this.clearPendingSeek();
      syncHonestAyahFromAudio();
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata, { once: true });
    audio.addEventListener('canplay', onVerify);
    audio.addEventListener('playing', onVerify);
    audio.addEventListener('seeked', onVerify);

    if (!awaitFreshMetadata && audio.readyState >= 1) {
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      applySeek();
    }
  }

  private revokeActiveBlobUrl() {
    if (this.activeBlobUrl) {
      URL.revokeObjectURL(this.activeBlobUrl);
      this.activeBlobUrl = null;
    }
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = 'auto';
    }
    this.audio.playbackRate = useAudioStore.getState().playbackRate;
    if (!this.listenersBound) {
      this.bindAudioListeners(this.audio);
      this.listenersBound = true;
    }
    if (!this.mediaHandlersBound) {
      this.bindMediaSessionHandlers();
      this.mediaHandlersBound = true;
    }
    return this.audio;
  }

  private bindAudioListeners(audio: HTMLAudioElement) {
    audio.addEventListener('loadstart', () => {
      const state = useAudioStore.getState();
      if (!state.isOpen) return;
      state.patchPlayback({
        isLoading: this.shouldShowLoadingOnLoad,
        error: null,
      });
    });

    audio.addEventListener('loadedmetadata', () => {
      audio.playbackRate = useAudioStore.getState().playbackRate;
      useAudioStore.getState().patchPlayback({
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      });
      this.updateMediaPositionState();
    });

    audio.addEventListener('canplay', () => {
      audio.playbackRate = useAudioStore.getState().playbackRate;
      useAudioStore.getState().patchPlayback({ isLoading: false });
    });

    audio.addEventListener('waiting', () => {
      if (useAudioStore.getState().isPlaying) {
        useAudioStore.getState().patchPlayback({ isLoading: true });
      }
    });

    audio.addEventListener('playing', () => {
      audio.playbackRate = useAudioStore.getState().playbackRate;
      useAudioStore.getState().patchPlayback({ isPlaying: true, isLoading: false, error: null });
      this.updateMediaMetadata();
      this.updateMediaPositionState();
    });

    audio.addEventListener('pause', () => {
      if (audio.ended) return;
      useAudioStore.getState().patchPlayback({ isPlaying: false });
      this.updateMediaPositionState();
    });

    audio.addEventListener('timeupdate', () => {
      const state = useAudioStore.getState();
      if (!state.isOpen || state.currentSurahId === null) return;

      const currentTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
      const currentTimeMs = currentTime * 1000;

      const activePendingSeek =
        this.pendingSeek && this.pendingSeek.token === this.activeLoadToken
          ? this.pendingSeek
          : null;
      const seekDecision = shouldAcceptTimeUpdateDuringSeek({
        currentTimeSec: currentTime,
        isSeeking: audio.seeking,
        pendingSeekActive: Boolean(activePendingSeek),
        pendingSeekTargetSec: activePendingSeek?.targetSec ?? 0,
        retriesUsed: activePendingSeek?.retries ?? 0,
        maxRetries: activePendingSeek?.maxRetries ?? 0,
      });

      if (seekDecision === 'ignore') {
        return;
      }
      if (seekDecision === 'retry' && activePendingSeek) {
        activePendingSeek.retries += 1;
        this.tryAssignCurrentTime(audio, activePendingSeek.targetSec);
        return;
      }
      if (activePendingSeek) {
        this.clearPendingSeek();
      }

      // 1. Evaluate Repeat for Memorization (ayah / range)
      if (
        (state.repeatMode === 'ayah' || state.repeatMode === 'range') &&
        state.timings.length > 0 &&
        Date.now() - this.lastRepeatSeekTs > 350
      ) {
        const repeatDecision = evaluateRepeatBoundary({
          mode: state.repeatMode,
          timings: state.timings,
          currentTimeMs,
          activeAyah: state.currentAyah,
          repeatRange: state.repeatRange,
          repeatRemaining: state.repeatRemaining,
          repeatLimit: state.repeatLimit,
        });

        if (repeatDecision.action === 'seek' && typeof repeatDecision.seekSeconds === 'number') {
          this.lastRepeatSeekTs = Date.now();
          audio.currentTime = repeatDecision.seekSeconds;
          if (typeof repeatDecision.targetAyah === 'number') {
            this.lastTrackedAyah = repeatDecision.targetAyah;
          }
          state.patchPlayback({
            currentTime: repeatDecision.seekSeconds,
            ...(typeof repeatDecision.nextRemaining === 'number'
              ? { repeatRemaining: repeatDecision.nextRemaining }
              : {}),
            ...(typeof repeatDecision.targetAyah === 'number'
              ? { currentAyah: repeatDecision.targetAyah }
              : {}),
          });
          return;
        }
      }

      // 2. Stop cleanly at end of a custom Wird range (unless repeating a range/ayah inside it)
      if (
        state.playbackRange &&
        state.repeatMode === 'none' &&
        state.timings.length > 0 &&
        isPastRangeEnd(state.timings, currentTimeMs, state.currentSurahId, state.playbackRange)
      ) {
        const stopKey = `${state.currentSurahId}:${state.playbackRange.endAyah}`;
        if (this.lastRangeStopKey !== stopKey) {
          this.lastRangeStopKey = stopKey;
          audio.pause();
          state.patchPlayback({
            isPlaying: false,
            currentTime,
            currentAyah: state.playbackRange.endAyah,
          });
          return;
        }
      }

      // 3. Resolve active ayah
      let nextAyah = state.currentAyah;
      if (state.timings.length > 0) {
        const resolved = resolveActiveAyahFromTime(state.timings, currentTimeMs);
        if (resolved !== null) {
          nextAyah = resolved;
        }
      }

      const ayahChanged = nextAyah !== this.lastTrackedAyah;
      if (ayahChanged) {
        this.lastTrackedAyah = nextAyah;
        // Reset finite ayah repeat counter when advancing to a different ayah naturally
        if (state.repeatMode === 'ayah' && state.repeatLimit > 0 && nextAyah !== null && nextAyah >= 1) {
          state.patchPlayback({ repeatRemaining: state.repeatLimit });
        }
      }

      state.patchPlayback({
        currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : state.duration,
        ...(ayahChanged ? { currentAyah: nextAyah } : {}),
      });

      if (ayahChanged) {
        this.updateMediaMetadata();
      }

      // 4. Preload next surah timing JSON when approaching the end
      if (
        Number.isFinite(audio.duration) &&
        audio.duration > 15 &&
        audio.duration - currentTime < 15
      ) {
        const nextSurah = getNextSurahInRange(state.currentSurahId, state.playbackRange);
        if (nextSurah !== null) {
          const reciter = getReciterById(state.reciterId);
          const preloadKey = `${reciter.v4Code}:${nextSurah}`;
          if (this.preloadedTimingKey !== preloadKey) {
            this.preloadedTimingKey = preloadKey;
            void fetchAyatTimings(reciter.id, nextSurah);
          }
        }
      }
    });

    audio.addEventListener('ended', () => {
      const state = useAudioStore.getState();
      if (!state.isOpen || state.currentSurahId === null) return;

      // Sleep timer: stop at end of surah
      if (state.sleepTimerMode === 'end_of_surah') {
        this.clearSleepTimer();
        state.patchPlayback({ isPlaying: false, isLoading: false });
        return;
      }

      // Repeat current surah loop
      if (state.repeatMode === 'surah') {
        const shouldRepeat = state.repeatLimit === 0 || state.repeatRemaining > 1;
        if (shouldRepeat) {
          if (state.repeatLimit > 0) {
            state.patchPlayback({ repeatRemaining: state.repeatRemaining - 1 });
          }
          audio.currentTime = 0;
          this.lastTrackedAyah = 0;
          void audio.play().catch(() => {
            state.patchPlayback({ isPlaying: false, isLoading: false });
          });
          return;
        }
        state.patchPlayback({ repeatMode: 'none', repeatRemaining: 0 });
      }

      const nextSurah = getNextSurahInRange(state.currentSurahId, state.playbackRange);
      if (nextSurah !== null) {
        void this.playSurah(nextSurah, {
          startAyah: 1,
          range: state.playbackRange,
          autoPlay: true,
        });
      } else {
        state.patchPlayback({ isPlaying: false, isLoading: false });
      }
    });

    audio.addEventListener('error', () => {
      const state = useAudioStore.getState();
      if (!state.isOpen || !audio.getAttribute('src')) return;

      // Silent one-time fallback from remote Opus to MP3 if a browser fails to decode Opus
      const canFallbackToMp3 =
        !state.isPlayingFromOfflineCache &&
        this.activeFormat === 'opus' &&
        state.currentSurahId !== null &&
        this.fallbackAttemptedForToken !== this.activeLoadToken &&
        (typeof navigator === 'undefined' || navigator.onLine);

      if (canFallbackToMp3 && state.currentSurahId !== null) {
        const token = this.activeLoadToken;
        this.fallbackAttemptedForToken = token;
        const reciter = getReciterById(state.reciterId);
        const mp3Url = buildSurahAudioUrl(reciter, state.currentSurahId, 'mp3');
        const pendingTargetSec =
          this.pendingSeek && this.pendingSeek.token === token
            ? this.pendingSeek.targetSec
            : null;
        const resumeAt = resolveFallbackResumeSeconds({
          audioCurrentTime: audio.currentTime,
          pendingSeekTargetSec: pendingTargetSec,
          stateCurrentTime: state.currentTime,
        });
        const resumeAyah =
          this.pendingSeek && this.pendingSeek.token === token
            ? this.pendingSeek.targetAyah
            : Math.max(1, state.currentAyah ?? 1);
        const shouldResume = state.isPlaying || this.shouldShowLoadingOnLoad;
        this.activeFormat = 'mp3';
        this.activeSourceKey = `${buildDownloadedAudioKey(state.reciterId, state.currentSurahId)}:mp3`;
        audio.src = mp3Url;
        audio.playbackRate = state.playbackRate;
        audio.load();
        if (resumeAt > 0) {
          this.applySeekWhenReady(audio, resumeAt, resumeAyah, token, shouldResume, true);
        } else if (shouldResume) {
          void audio.play().catch(() => {
            useAudioStore.getState().patchPlayback({ isPlaying: false, isLoading: false });
          });
        }
        return;
      }

      if (state.isPlayingFromOfflineCache) {
        state.patchPlayback({
          isPlaying: false,
          isLoading: false,
          error:
            this.activeFormat === 'opus'
              ? 'تعذر تشغيل الملف المحمّل بصيغة Opus على هذا الجهاز. جرّب إعادة تحميل السورة بصيغة MP3.'
              : 'تعذر تشغيل الملف المحمّل لهذه السورة. جرّب إعادة تحميلها.',
        });
        return;
      }

      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      state.patchPlayback({
        isPlaying: false,
        isLoading: false,
        error: offline
          ? 'لا يوجد اتصال بالإنترنت وهذه السورة غير محمّلة على جهازك.'
          : 'تعذر تحميل التلاوة. يرجى المحاولة مرة أخرى.',
      });
    });
  }

  private bindMediaSessionHandlers() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    try {
      session.setActionHandler('play', () => {
        void this.resume();
      });
      session.setActionHandler('pause', () => {
        this.pause();
      });
      session.setActionHandler('previoustrack', () => {
        void this.prevAyah();
      });
      session.setActionHandler('nexttrack', () => {
        void this.nextAyah();
      });
      session.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && Number.isFinite(details.seekTime)) {
          this.seekToSeconds(details.seekTime);
        }
      });
    } catch {
      // Ignore unsupported action handlers
    }
  }

  private updateMediaMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const state = useAudioStore.getState();
    if (state.currentSurahId === null) return;
    const surah = getSurahMeta(state.currentSurahId);
    const reciter = getReciterById(state.reciterId);
    const ayahLabel =
      state.currentAyah !== null && state.currentAyah > 0
        ? ` • الآية ${state.currentAyah}`
        : state.currentAyah === 0
          ? ' • البسملة'
          : '';
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `سورة ${surah?.name ?? state.currentSurahId}${ayahLabel}`,
        artist: reciter.name,
        album: `القرآن الكريم — ${reciter.rewaya} (${reciter.style})`,
      });
    } catch {
      // Ignore MediaMetadata errors
    }
  }

  private updateMediaPositionState() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !this.audio) return;
    if (typeof navigator.mediaSession.setPositionState !== 'function') return;
    const duration = this.audio.duration;
    const position = this.audio.currentTime;
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return;
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: this.audio.playbackRate || 1,
        position: Math.min(position, duration),
      });
    } catch {
      // Ignore invalid position state errors
    }
  }

  async playSurah(
    surahId: number,
    options: {
      startAyah?: number;
      range?: PlaybackRange | null;
      autoPlay?: boolean;
      reciterId?: ReciterId;
    } = {}
  ): Promise<void> {
    const audio = this.ensureAudio();
    if (!audio) return;

    const token = ++this.activeLoadToken;
    const store = useAudioStore.getState();
    const reciterId = options.reciterId ?? store.reciterId;
    const reciter = getReciterById(reciterId);
    const startAyah = Math.max(1, options.startAyah ?? 1);
    const range = options.range !== undefined ? options.range : store.playbackRange;
    const autoPlay = options.autoPlay ?? true;
    const preferredFormat = resolveEffectiveAudioFormat(store.audioQuality, detectOpusSupport());
    const remoteUrl = buildSurahAudioUrl(reciter, surahId, preferredFormat);
    const baseKey = buildDownloadedAudioKey(reciterId, surahId);
    const sourceKey = `${baseKey}:${preferredFormat}`;

    this.clearPendingSeek();
    this.lastRangeStopKey = null;
    this.lastTrackedAyah = startAyah === 1 ? 0 : null;

    // Reset range repeat if switching surah
    const isSurahChanged = store.currentSurahId !== null && store.currentSurahId !== surahId;
    if (isSurahChanged && store.repeatMode === 'range') {
      store.patchPlayback({ repeatMode: 'none', repeatRange: null, repeatRemaining: 0 });
    }

    const isSameSource =
      (this.activeSourceKey === sourceKey ||
        (store.isPlayingFromOfflineCache && this.activeSourceKey?.startsWith(`${baseKey}:`))) &&
      Boolean(audio.getAttribute('src'));

    store.patchPlayback({
      isOpen: true,
      error: null,
      isPlayerCollapsed: false,
      currentSurahId: surahId,
      playbackRange: range,
      ...(options.reciterId ? { reciterId: options.reciterId } : {}),
    });

    // Fast path: same surah & reciter already loaded -> seek directly & reliably
    if (isSameSource && store.timings.length > 0) {
      const seekResult = resolveSeekResult(store.timings, startAyah);
      this.applySeekWhenReady(
        audio,
        seekResult.seconds,
        seekResult.effectiveAyah,
        token,
        autoPlay,
        false
      );
      return;
    }

    // Check dedicated offline audio Cache API first
    let resolvedReciterId: ReciterId = reciterId;
    let resolvedReciter = reciter;
    let resolvedBaseKey = baseKey;
    let cachedAudio = await getCachedSurahBlobUrl(reciterId, surahId);
    if (this.activeLoadToken !== token) {
      if (cachedAudio) URL.revokeObjectURL(cachedAudio.url);
      return;
    }

    const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
    // If offline and the active reciter isn't cached (e.g. user downloaded Juz Amma for another reciter),
    // automatically play an available downloaded reciter for this surah instead of failing.
    if (!cachedAudio && isOffline && !options.reciterId) {
      const { recordedFallbacks, unrecordedFallbacks } = getOfflineReciterLookupOrder(
        reciterId,
        surahId,
        useAudioStore.getState().downloadedMap
      );
      for (const candidateReciterId of [...recordedFallbacks, ...unrecordedFallbacks]) {
        const candidateAudio = await getCachedSurahBlobUrl(candidateReciterId, surahId);
        if (this.activeLoadToken !== token) {
          if (candidateAudio) URL.revokeObjectURL(candidateAudio.url);
          return;
        }
        if (candidateAudio) {
          cachedAudio = candidateAudio;
          resolvedReciterId = candidateReciterId;
          resolvedReciter = getReciterById(candidateReciterId);
          resolvedBaseKey = buildDownloadedAudioKey(candidateReciterId, surahId);
          break;
        }
      }
    }

    if (!cachedAudio && isOffline) {
      store.patchPlayback({
        isOpen: true,
        isPlaying: false,
        isLoading: false,
        isPlayingFromOfflineCache: false,
        error: buildOfflineUnavailableMessage(
          reciterId,
          surahId,
          useAudioStore.getState().downloadedMap,
          Boolean(options.reciterId)
        ),
        currentSurahId: surahId,
        currentAyah: startAyah,
        playbackRange: range,
        currentTime: 0,
        duration: 0,
        timings: [],
        timingsAvailable: false,
      });
      return;
    }

    this.revokeActiveBlobUrl();
    const resolvedSrc = cachedAudio?.url ?? remoteUrl;
    const resolvedFormat: AudioFormat = cachedAudio?.format ?? preferredFormat;
    if (cachedAudio) {
      this.activeBlobUrl = cachedAudio.url;
    }
    this.activeFormat = resolvedFormat;
    this.activeSourceKey = `${resolvedBaseKey}:${resolvedFormat}`;
    this.fallbackAttemptedForToken = null;

    this.shouldShowLoadingOnLoad = autoPlay;

    store.patchPlayback({
      reciterId: resolvedReciterId,
      isLoading: autoPlay,
      isPlayingFromOfflineCache: Boolean(cachedAudio),
      currentAyah: startAyah > 1 ? null : 1,
      currentTime: 0,
      duration: 0,
      timings: [],
      timingsAvailable: false,
    });

    audio.preload = autoPlay ? 'auto' : 'metadata';
    audio.src = resolvedSrc;
    audio.playbackRate = useAudioStore.getState().playbackRate;
    audio.load();

    // Track whether the NEW source has already fired loadedmetadata while timings are fetching
    let metadataSeenForNewLoad = false;
    const onNewMetadata = () => {
      if (this.activeLoadToken === token) {
        metadataSeenForNewLoad = true;
      }
    };
    audio.addEventListener('loadedmetadata', onNewMetadata, { once: true });

    let playPromise: Promise<void> | null = null;
    if (autoPlay && startAyah <= 1) {
      playPromise = audio.play().catch(() => {
        if (this.activeLoadToken === token) {
          useAudioStore.getState().patchPlayback({ isPlaying: false, isLoading: false });
        }
      });
    }

    const timings = await fetchAyatTimings(resolvedReciter.id, surahId);
    audio.removeEventListener('loadedmetadata', onNewMetadata);
    if (this.activeLoadToken !== token) return;

    useAudioStore.getState().patchPlayback({
      timings,
      timingsAvailable: timings.length > 0,
    });

    if (startAyah > 1) {
      const seekResult = resolveSeekResult(timings, startAyah);
      if (seekResult.found) {
        this.applySeekWhenReady(
          audio,
          seekResult.seconds,
          seekResult.effectiveAyah,
          token,
          autoPlay,
          !metadataSeenForNewLoad
        );
      } else {
        // Stay honest when timings are missing or don't contain the requested ayah:
        // start at 0:00 and display ayah 1 instead of lying about reciting ayah N.
        this.lastTrackedAyah = 1;
        useAudioStore.getState().patchPlayback({
          currentAyah: 1,
          currentTime: 0,
        });
        this.updateMediaMetadata();
        if (autoPlay) {
          void audio.play().catch(() => {
            if (this.activeLoadToken === token) {
              useAudioStore.getState().patchPlayback({ isPlaying: false, isLoading: false });
            }
          });
        } else {
          useAudioStore.getState().patchPlayback({ isLoading: false });
        }
      }
    } else if (playPromise) {
      await playPromise;
    }

    this.updateMediaMetadata();
  }

  async resume(): Promise<void> {
    const audio = this.ensureAudio();
    const state = useAudioStore.getState();
    if (!audio || state.currentSurahId === null) return;

    if (!audio.getAttribute('src') || state.error) {
      await this.playSurah(state.currentSurahId, {
        startAyah: Math.max(1, state.currentAyah ?? 1),
        range: state.playbackRange,
        autoPlay: true,
      });
      return;
    }

    try {
      this.shouldShowLoadingOnLoad = true;
      audio.preload = 'auto';
      audio.playbackRate = state.playbackRate;
      state.patchPlayback({
        error: null,
        isLoading: audio.readyState < 3,
      });
      await audio.play();
    } catch {
      state.patchPlayback({ isPlaying: false, isLoading: false });
    }
  }

  pause(): void {
    if (!this.audio) return;
    this.audio.pause();
    useAudioStore.getState().patchPlayback({ isPlaying: false });
  }

  async togglePlay(): Promise<void> {
    if (useAudioStore.getState().isPlaying) {
      this.pause();
    } else {
      await this.resume();
    }
  }

  seekToSeconds(seconds: number): void {
    const audio = this.audio;
    if (!audio || !Number.isFinite(seconds)) return;
    this.clearPendingSeek();
    const clamped = Math.max(
      0,
      Number.isFinite(audio.duration) ? Math.min(seconds, audio.duration) : seconds
    );
    try {
      audio.currentTime = clamped;
    } catch {
      return;
    }
    const state = useAudioStore.getState();
    const activeAyah =
      state.timings.length > 0
        ? resolveActiveAyahFromTime(state.timings, clamped * 1000)
        : state.currentAyah;
    this.lastTrackedAyah = activeAyah;
    this.lastRangeStopKey = null;
    state.patchPlayback({
      currentTime: clamped,
      ...(activeAyah !== null ? { currentAyah: activeAyah } : {}),
    });
    this.updateMediaPositionState();
  }

  async nextAyah(): Promise<void> {
    const state = useAudioStore.getState();
    if (state.currentSurahId === null) return;
    const verseCount = getSurahVerseCount(state.currentSurahId);
    const target = getNextAyahTarget(
      state.currentSurahId,
      state.currentAyah ?? 1,
      verseCount,
      state.playbackRange
    );
    if (!target) return;

    if (target.surahId !== state.currentSurahId) {
      await this.playSurah(target.surahId, {
        startAyah: target.ayah,
        range: state.playbackRange,
        autoPlay: state.isPlaying,
      });
      return;
    }

    if (state.timings.length > 0) {
      const seekSec = resolveSeekTimeForAyah(state.timings, target.ayah);
      this.seekToSeconds(seekSec);
      state.patchPlayback({
        currentAyah: target.ayah,
        ...(state.repeatMode === 'ayah' && state.repeatLimit > 0
          ? { repeatRemaining: state.repeatLimit }
          : {}),
      });
      this.lastTrackedAyah = target.ayah;
      this.updateMediaMetadata();
    }
  }

  async prevAyah(): Promise<void> {
    const state = useAudioStore.getState();
    if (state.currentSurahId === null) return;
    const target = getPrevAyahTarget(
      state.currentSurahId,
      state.currentAyah ?? 1,
      state.playbackRange,
      getSurahVerseCount
    );
    if (!target) return;

    if (target.surahId !== state.currentSurahId) {
      await this.playSurah(target.surahId, {
        startAyah: target.ayah,
        range: state.playbackRange,
        autoPlay: state.isPlaying,
      });
      return;
    }

    if (state.timings.length > 0) {
      const seekSec = resolveSeekTimeForAyah(state.timings, target.ayah);
      this.seekToSeconds(seekSec);
      state.patchPlayback({
        currentAyah: target.ayah,
        ...(state.repeatMode === 'ayah' && state.repeatLimit > 0
          ? { repeatRemaining: state.repeatLimit }
          : {}),
      });
      this.lastTrackedAyah = target.ayah;
      this.updateMediaMetadata();
    } else {
      this.seekToSeconds(0);
    }
  }

  async selectReciter(reciterId: ReciterId): Promise<void> {
    const state = useAudioStore.getState();
    const prevReciterId = state.reciterId;
    state.setReciterId(reciterId);
    state.setReciterModalOpen(false);

    if (prevReciterId === reciterId) return;
    if (state.isOpen && state.currentSurahId !== null) {
      const shouldResume = state.isPlaying;
      const resumeAyah = Math.max(1, state.currentAyah ?? 1);
      await this.playSurah(state.currentSurahId, {
        startAyah: resumeAyah,
        range: state.playbackRange,
        autoPlay: shouldResume,
        reciterId,
      });
    }
  }

  // ---------- Phase 2: Speed ----------
  setPlaybackRate(rate: PlaybackRate): void {
    const safe = clampPlaybackRate(rate);
    useAudioStore.getState().setPlaybackRate(safe);
    if (this.audio) {
      this.audio.playbackRate = safe;
    }
    this.updateMediaPositionState();
  }

  // ---------- API v4: Audio Quality (Opus Data Saver / Standard MP3) ----------
  async setAudioQuality(quality: AudioQuality): Promise<void> {
    const state = useAudioStore.getState();
    const prevQuality = state.audioQuality;
    state.setAudioQuality(quality);

    if (prevQuality === quality) return;
    if (state.isOpen && state.currentSurahId !== null && !state.isPlayingFromOfflineCache) {
      await this.playSurah(state.currentSurahId, {
        startAyah: Math.max(1, state.currentAyah ?? 1),
        range: state.playbackRange,
        autoPlay: state.isPlaying,
      });
    }
  }

  // ---------- Phase 2: Repeat for Memorization ----------
  setRepeatConfig(config: {
    mode: RepeatMode;
    limit?: number;
    range?: RepeatRange | null;
  }): void {
    const state = useAudioStore.getState();
    const surahId = state.currentSurahId;
    const verseCount = surahId ? getSurahVerseCount(surahId) : 1;
    const nextLimit = config.limit !== undefined ? Math.max(0, Math.floor(config.limit)) : state.repeatLimit;

    let nextRange: RepeatRange | null = null;
    if (config.mode === 'range') {
      const fallbackAyah = Math.max(1, state.currentAyah ?? 1);
      const raw = config.range ?? state.repeatRange ?? { fromAyah: fallbackAyah, toAyah: Math.min(verseCount, fallbackAyah + 2) };
      nextRange = normalizeRepeatRange(raw.fromAyah, raw.toAyah, verseCount);
    }

    state.patchPlayback({
      repeatMode: config.mode,
      repeatLimit: nextLimit,
      repeatRemaining: nextLimit,
      repeatRange: nextRange,
    });

    // When activating range repeat, jump immediately to the start of the chosen range if outside
    if (config.mode === 'range' && nextRange && state.timings.length > 0) {
      const current = state.currentAyah ?? 0;
      if (current < nextRange.fromAyah || current > nextRange.toAyah) {
        const startSec = resolveSeekTimeForAyah(state.timings, nextRange.fromAyah);
        this.seekToSeconds(startSec);
      }
    }
  }

  // ---------- Phase 2: Sleep Timer ----------
  clearSleepTimer(): void {
    if (this.sleepTimerTimeoutId !== null) {
      window.clearTimeout(this.sleepTimerTimeoutId);
      this.sleepTimerTimeoutId = null;
    }
    useAudioStore.getState().patchPlayback({
      sleepTimerMode: 'off',
      sleepTimerEndsAt: null,
    });
  }

  setSleepTimerMinutes(minutes: number): void {
    this.clearSleepTimer();
    const safeMinutes = Math.max(1, Math.round(minutes));
    const durationMs = safeMinutes * 60 * 1000;
    const endsAt = Date.now() + durationMs;
    useAudioStore.getState().patchPlayback({
      sleepTimerMode: 'minutes',
      sleepTimerEndsAt: endsAt,
    });
    this.sleepTimerTimeoutId = window.setTimeout(() => {
      this.sleepTimerTimeoutId = null;
      this.pause();
      useAudioStore.getState().patchPlayback({
        sleepTimerMode: 'off',
        sleepTimerEndsAt: null,
      });
    }, durationMs);
  }

  setSleepTimerEndOfSurah(): void {
    this.clearSleepTimer();
    useAudioStore.getState().patchPlayback({
      sleepTimerMode: 'end_of_surah',
      sleepTimerEndsAt: null,
    });
  }

  // ---------- Phase 2: Offline Audio Downloads ----------
  async ensureDownloadsReconciled(): Promise<void> {
    if (this.downloadsReconciled) return;
    this.downloadsReconciled = true;
    const verified = await reconcileDownloadedRecords();
    useAudioStore.getState().patchPlayback({ downloadedMap: verified });
  }

  async downloadSurah(reciterId: ReciterId, surahId: number): Promise<void> {
    const key = buildDownloadedAudioKey(reciterId, surahId);
    const state = useAudioStore.getState();

    // Cancel any existing download first
    if (this.downloadAbortController) {
      this.downloadAbortController.abort();
      this.downloadAbortController = null;
    }

    const abortController = new AbortController();
    this.downloadAbortController = abortController;

    state.patchPlayback({
      downloadingKey: key,
      downloadProgress: 0,
      downloadError: null,
    });

    try {
      const preferredFormat = resolveEffectiveAudioFormat(state.audioQuality, detectOpusSupport());
      const record = await downloadSurahForOffline(reciterId, surahId, {
        format: preferredFormat,
        signal: abortController.signal,
        onProgress: (percent) => {
          if (this.downloadAbortController === abortController) {
            useAudioStore.getState().patchPlayback({ downloadProgress: percent });
          }
        },
      });

      const latest = useAudioStore.getState();
      const nextMap = { ...latest.downloadedMap, [record.key]: record };
      const isActiveSurah = Boolean(this.activeSourceKey?.startsWith(`${record.key}:`));
      latest.patchPlayback({
        downloadedMap: nextMap,
        downloadingKey: null,
        downloadProgress: 0,
        downloadError: null,
        ...(isActiveSurah ? { isPlayingFromOfflineCache: true } : {}),
      });
    } catch (error) {
      if (abortController.signal.aborted) {
        useAudioStore.getState().patchPlayback({
          downloadingKey: null,
          downloadProgress: 0,
        });
        return;
      }
      const message =
        error instanceof Error ? error.message : 'تعذر تحميل السورة للاستماع بدون إنترنت.';
      useAudioStore.getState().patchPlayback({
        downloadingKey: null,
        downloadProgress: 0,
        downloadError: message,
      });
    } finally {
      if (this.downloadAbortController === abortController) {
        this.downloadAbortController = null;
      }
    }
  }

  cancelDownload(): void {
    if (this.downloadAbortController) {
      this.downloadAbortController.abort();
      this.downloadAbortController = null;
    }
    useAudioStore.getState().patchPlayback({
      downloadingKey: null,
      downloadProgress: 0,
      downloadError: null,
    });
  }

  async deleteDownloadedSurah(reciterId: ReciterId, surahId: number): Promise<void> {
    const updated = await removeDownloadedSurah(reciterId, surahId);
    const key = buildDownloadedAudioKey(reciterId, surahId);
    const isActiveSurah = Boolean(this.activeSourceKey?.startsWith(`${key}:`));
    useAudioStore.getState().patchPlayback({
      downloadedMap: updated,
      ...(isActiveSurah ? { isPlayingFromOfflineCache: false } : {}),
    });
  }

  async clearAllDownloads(): Promise<void> {
    await clearAllDownloadedSurahs();
    useAudioStore.getState().patchPlayback({
      downloadedMap: {},
      isPlayingFromOfflineCache: false,
      downloadError: null,
    });
  }

  async retry(): Promise<void> {
    const state = useAudioStore.getState();
    if (state.currentSurahId === null) return;
    await this.playSurah(state.currentSurahId, {
      startAyah: Math.max(1, state.currentAyah ?? 1),
      range: state.playbackRange,
      autoPlay: true,
    });
  }

  close(): void {
    this.activeLoadToken += 1;
    this.clearPendingSeek();
    this.activeSourceKey = null;
    this.lastTrackedAyah = null;
    this.lastRangeStopKey = null;
    this.clearSleepTimer();
    this.revokeActiveBlobUrl();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    }
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = null;
      } catch {
        // Ignore cleanup errors
      }
    }
    useAudioStore.getState().resetPlayback();
  }
}

export const quranAudioController = new QuranAudioController();
