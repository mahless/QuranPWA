import { INITIAL_BULK_DOWNLOAD_STATE, useAudioStore } from '../store/useAudioStore';
import {
  BulkDownloadScope,
  BulkDownloadTaskMeta,
  computePendingSurahs,
  getRecommendedConcurrency,
  getTargetSurahIds,
  shouldRetryDownloadError,
} from '../utils/bulkDownloadUtils';
import {
  AudioFormat,
  ReciterId,
  buildDownloadedAudioKey,
  detectOpusSupport,
  resolveEffectiveAudioFormat,
} from '../utils/quranAudioUtils';
import {
  downloadSurahForOffline,
  isAudioCacheSupported,
  loadDownloadedMetadata,
  removeDownloadedReciter,
} from './quranAudioOffline';

const BULK_TASK_STORAGE_KEY = 'quran-audio-bulk-task-v1';
const MAX_RETRIES_PER_SURAH = 2;

export interface StorageHealthInfo {
  usageBytes?: number;
  quotaBytes?: number;
  availableBytes?: number;
  isPersisted: boolean;
  canPersist: boolean;
}

function saveBulkTaskMeta(meta: BulkDownloadTaskMeta | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!meta) {
      window.localStorage.removeItem(BULK_TASK_STORAGE_KEY);
    } else {
      window.localStorage.setItem(BULK_TASK_STORAGE_KEY, JSON.stringify(meta));
    }
  } catch {
    // Ignore storage errors
  }
}

function loadBulkTaskMeta(): BulkDownloadTaskMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BULK_TASK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BulkDownloadTaskMeta;
    if (
      !parsed ||
      !parsed.reciterId ||
      !Array.isArray(parsed.targetSurahIds) ||
      parsed.targetSurahIds.length === 0
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getStorageHealthInfo(): Promise<StorageHealthInfo> {
  const result: StorageHealthInfo = {
    isPersisted: false,
    canPersist:
      typeof navigator !== 'undefined' &&
      Boolean(navigator.storage) &&
      typeof navigator.storage.persist === 'function',
  };

  if (typeof navigator === 'undefined' || !navigator.storage) {
    return result;
  }

  try {
    if (typeof navigator.storage.persisted === 'function') {
      result.isPersisted = await navigator.storage.persisted();
    }
  } catch {
    // Ignore
  }

  try {
    if (typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      if (typeof estimate.usage === 'number') result.usageBytes = estimate.usage;
      if (typeof estimate.quota === 'number') {
        result.quotaBytes = estimate.quota;
        if (typeof estimate.usage === 'number') {
          result.availableBytes = Math.max(0, estimate.quota - estimate.usage);
        }
      }
    }
  } catch {
    // Ignore
  }

  return result;
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.storage ||
    typeof navigator.storage.persist !== 'function'
  ) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

class QuranAudioBulkDownloadManager {
  private abortController: AbortController | null = null;
  private wakeLock: WakeLockSentinel | null = null;
  private initialized = false;
  private isPausedByUser = false;

  hydrateSavedTask(): void {
    if (this.initialized) return;
    this.initialized = true;
    const saved = loadBulkTaskMeta();
    if (!saved) return;

    const downloadedMap = loadDownloadedMetadata();
    const pending = computePendingSurahs(saved.targetSurahIds, saved.reciterId, downloadedMap);
    if (pending.length === 0) {
      saveBulkTaskMeta(null);
      return;
    }

    const completedCount = saved.targetSurahIds.length - pending.length;
    useAudioStore.getState().patchBulkDownload({
      status: 'paused',
      reciterId: saved.reciterId,
      scope: saved.scope,
      format: saved.format,
      targetSurahIds: saved.targetSurahIds,
      totalCount: saved.targetSurahIds.length,
      completedCount,
      failedSurahIds: saved.failedSurahIds ?? [],
      currentSurahId: pending[0] ?? null,
      currentSurahProgress: 0,
      error: null,
    });
  }

  private async acquireWakeLock(): Promise<void> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    if (this.wakeLock) return;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      this.wakeLock = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.wakeLock === sentinel) {
          this.wakeLock = null;
        }
      });
    } catch {
      // Wake lock is best-effort
    }
  }

  private async releaseWakeLock(): Promise<void> {
    if (!this.wakeLock) return;
    const sentinel = this.wakeLock;
    this.wakeLock = null;
    try {
      await sentinel.release();
    } catch {
      // Ignore release errors
    }
  }

  private getConcurrency(): number {
    if (typeof navigator === 'undefined') return 2;
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    return getRecommendedConcurrency(nav.connection?.saveData, nav.connection?.effectiveType);
  }

  private async downloadWithRetry(
    reciterId: ReciterId,
    surahId: number,
    format: AudioFormat,
    signal: AbortSignal,
    onProgress: (percent: number) => void
  ): Promise<void> {
    let attempt = 0;
    while (true) {
      try {
        const record = await downloadSurahForOffline(reciterId, surahId, {
          format,
          signal,
          onProgress,
        });
        const store = useAudioStore.getState();
        store.patchPlayback({
          downloadedMap: { ...store.downloadedMap, [record.key]: record },
        });
        return;
      } catch (error) {
        if (signal.aborted) throw error;
        const isOnline = typeof navigator === 'undefined' || navigator.onLine;
        attempt += 1;
        if (attempt > MAX_RETRIES_PER_SURAH || !shouldRetryDownloadError(error, isOnline)) {
          throw error;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 600 * attempt));
        if (signal.aborted) throw error;
      }
    }
  }

  async start(
    reciterId: ReciterId,
    scope: BulkDownloadScope,
    formatOverride?: AudioFormat
  ): Promise<void> {
    if (!isAudioCacheSupported()) {
      useAudioStore.getState().patchBulkDownload({
        status: 'error',
        error: 'المتصفح الحالي لا يدعم حفظ التلاوات للاستماع بدون إنترنت.',
      });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      useAudioStore.getState().patchBulkDownload({
        status: 'paused',
        error: 'لا يوجد اتصال بالإنترنت حالياً. يمكنك المحاولة عند عودة الشبكة.',
      });
      return;
    }

    // Cancel any previous running queue first
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    const store = useAudioStore.getState();
    const format: AudioFormat =
      formatOverride ?? resolveEffectiveAudioFormat(store.audioQuality, detectOpusSupport());
    const targetSurahIds = getTargetSurahIds(scope);
    const pendingInitial = computePendingSurahs(targetSurahIds, reciterId, store.downloadedMap);

    if (pendingInitial.length === 0) {
      saveBulkTaskMeta(null);
      store.patchBulkDownload({
        status: 'completed',
        reciterId,
        scope,
        format,
        targetSurahIds,
        totalCount: targetSurahIds.length,
        completedCount: targetSurahIds.length,
        failedSurahIds: [],
        currentSurahId: null,
        currentSurahProgress: 100,
        error: null,
      });
      return;
    }

    // Best-effort persistent storage & wake lock while downloading large sets
    void requestPersistentStorage();
    void this.acquireWakeLock();

    this.isPausedByUser = false;
    const controller = new AbortController();
    this.abortController = controller;

    const failedSurahIds: number[] = [];
    const queue = [...pendingInitial];
    const progressBySurah = new Map<number, number>();
    let completedCount = targetSurahIds.length - pendingInitial.length;

    const meta: BulkDownloadTaskMeta = {
      reciterId,
      scope,
      format,
      targetSurahIds,
      failedSurahIds: [],
    };
    saveBulkTaskMeta(meta);

    store.patchBulkDownload({
      status: 'running',
      reciterId,
      scope,
      format,
      targetSurahIds,
      totalCount: targetSurahIds.length,
      completedCount,
      failedSurahIds: [],
      currentSurahId: queue[0] ?? null,
      currentSurahProgress: 0,
      error: null,
    });

    const workerCount = Math.min(this.getConcurrency(), queue.length);

    const runWorker = async () => {
      while (queue.length > 0 && !controller.signal.aborted) {
        const surahId = queue.shift();
        if (surahId === undefined) break;

        // Re-check live metadata in case this surah was downloaded individually meanwhile
        const key = buildDownloadedAudioKey(reciterId, surahId);
        if (useAudioStore.getState().downloadedMap[key]) {
          continue;
        }

        useAudioStore.getState().patchBulkDownload({
          currentSurahId: surahId,
          currentSurahProgress: 0,
        });

        try {
          await this.downloadWithRetry(reciterId, surahId, format, controller.signal, (pct) => {
            progressBySurah.set(surahId, pct);
            const activePcts = [...progressBySurah.values()];
            const avg =
              activePcts.length > 0
                ? Math.round(activePcts.reduce((a, b) => a + b, 0) / activePcts.length)
                : pct;
            if (!controller.signal.aborted) {
              useAudioStore.getState().patchBulkDownload({
                currentSurahId: surahId,
                currentSurahProgress: avg,
              });
            }
          });
          progressBySurah.delete(surahId);
          completedCount += 1;
          useAudioStore.getState().patchBulkDownload({
            completedCount,
          });
        } catch (err) {
          progressBySurah.delete(surahId);
          if (controller.signal.aborted) {
            break;
          }
          failedSurahIds.push(surahId);
          meta.failedSurahIds = [...failedSurahIds];
          saveBulkTaskMeta(meta);
          useAudioStore.getState().patchBulkDownload({
            failedSurahIds: [...failedSurahIds],
          });

          // If user went offline mid-queue, pause cleanly so they can resume later
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            controller.abort();
            useAudioStore.getState().patchBulkDownload({
              status: 'paused',
              error: 'انقطع الاتصال بالإنترنت. يمكنك الاستكمال فور عودة الشبكة.',
            });
            break;
          }
          void err;
        }
      }
    };

    try {
      await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
      void this.releaseWakeLock();
    }

    const latest = useAudioStore.getState();
    const remaining = computePendingSurahs(targetSurahIds, reciterId, latest.downloadedMap);

    if (controller.signal.aborted) {
      if (this.isPausedByUser) {
        latest.patchBulkDownload({
          status: 'paused',
          completedCount: targetSurahIds.length - remaining.length,
          currentSurahId: remaining[0] ?? null,
          currentSurahProgress: 0,
          error: null,
        });
      }
      return;
    }

    if (remaining.length === 0) {
      saveBulkTaskMeta(null);
      latest.patchBulkDownload({
        status: 'completed',
        completedCount: targetSurahIds.length,
        failedSurahIds: [],
        currentSurahId: null,
        currentSurahProgress: 100,
        error: null,
      });
    } else {
      latest.patchBulkDownload({
        status: 'error',
        completedCount: targetSurahIds.length - remaining.length,
        failedSurahIds,
        currentSurahId: remaining[0] ?? null,
        currentSurahProgress: 0,
        error: `تعذر تحميل ${failedSurahIds.length} سورة. اضغط استكمال لإعادة المحاولة.`,
      });
    }
  }

  pause(): void {
    this.isPausedByUser = true;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    void this.releaseWakeLock();
    const state = useAudioStore.getState().bulkDownload;
    if (state.status === 'running') {
      useAudioStore.getState().patchBulkDownload({
        status: 'paused',
        currentSurahProgress: 0,
      });
    }
  }

  async resume(): Promise<void> {
    const state = useAudioStore.getState().bulkDownload;
    if (!state.reciterId || !state.scope) return;
    await this.start(state.reciterId, state.scope, state.format ?? undefined);
  }

  cancel(): void {
    this.isPausedByUser = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    void this.releaseWakeLock();
    saveBulkTaskMeta(null);
    useAudioStore.getState().patchBulkDownload({ ...INITIAL_BULK_DOWNLOAD_STATE });
  }

  async deleteReciterDownloads(reciterId: ReciterId): Promise<void> {
    const state = useAudioStore.getState();
    if (state.bulkDownload.reciterId === reciterId && state.bulkDownload.status === 'running') {
      this.cancel();
    }
    const updated = await removeDownloadedReciter(reciterId);
    const activeSurah = state.currentSurahId;
    const activeIsDeleted =
      state.reciterId === reciterId &&
      activeSurah !== null &&
      !updated[buildDownloadedAudioKey(reciterId, activeSurah)];

    state.patchPlayback({
      downloadedMap: updated,
      ...(activeIsDeleted ? { isPlayingFromOfflineCache: false } : {}),
    });

    if (state.bulkDownload.reciterId === reciterId) {
      saveBulkTaskMeta(null);
      state.patchBulkDownload({ ...INITIAL_BULK_DOWNLOAD_STATE });
    }
  }
}

export const quranAudioBulkDownload = new QuranAudioBulkDownloadManager();
