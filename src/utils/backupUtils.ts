import { Bookmark, useStore } from '../store/useStore';
import { useWirdStore } from '../store/useWirdStore';
import { useAudioStore } from '../store/useAudioStore';
import { WirdProgress, WirdSettings } from '../types/wird';
import { TOTAL_VERSES } from './wirdUtils';
import {
  AudioQuality,
  DEFAULT_RECITER_ID,
  PlaybackRate,
  RECITERS,
  ReciterId,
  clampPlaybackRate,
  normalizeAudioQuality,
} from './quranAudioUtils';

export const BACKUP_FILENAME = 'quran-guide-backup.json';
export const BACKUP_APP_ID = 'dalel-alquran';
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_META_STORAGE_KEY = 'dalel_backup_meta';

const AZKAR_KEY_PREFIX = 'azkar_counts_';
const HEART_MESSAGE_DATE_KEY = 'last_opened_date';
const LEGACY_HEART_MESSAGE_DATE_KEY = 'CapacitorStorage.last_opened_date';

const IDB_NAME = 'DalelBackupDB';
const IDB_STORE_NAME = 'handles';
const IDB_HANDLE_KEY = 'primary-backup-file';

export interface BackupAppState {
  theme: 'light' | 'dark' | 'auto';
  fontSize: number;
  uiFontSize: number;
  keepScreenAwake?: boolean;
  lastReadSurah: number | null;
  bookmarks: Bookmark[];
  favoriteHadiths: number[];
}

export interface BackupAudioPreferences {
  reciterId: ReciterId;
  followRecitation: boolean;
  playbackRate: PlaybackRate;
  audioQuality?: AudioQuality;
}

export interface BackupWirdState {
  settings: WirdSettings;
  progress: WirdProgress;
}

export interface BackupExtraStorage {
  azkarCounts: Record<string, Record<number, number>>;
  lastOpenedDate: string | null;
  audioPreferences?: BackupAudioPreferences;
}

export interface AppBackupPayload {
  app: typeof BACKUP_APP_ID;
  version: number;
  exportedAt: string;
  appState: BackupAppState;
  wirdState: BackupWirdState;
  extraStorage: BackupExtraStorage;
}

export interface BackupMeta {
  fileName: string;
  lastBackupAt: string;
  hasLinkedHandle: boolean;
}

export interface ExportBackupResult {
  status: 'overwritten' | 'created' | 'downloaded' | 'cancelled';
  fileName: string;
  exportedAt?: string;
}

export interface ImportBackupResult {
  status: 'imported' | 'cancelled';
  fileName?: string;
  payload?: AppBackupPayload;
  linkedForOverwrite?: boolean;
}

interface FSHandlePermissionDescriptor {
  mode?: 'read' | 'readwrite';
}

interface ExtendableFileSystemFileHandle extends FileSystemFileHandle {
  queryPermission?: (descriptor?: FSHandlePermissionDescriptor) => Promise<PermissionState>;
  requestPermission?: (descriptor?: FSHandlePermissionDescriptor) => Promise<PermissionState>;
}

interface PickerWindow extends Window {
  showSaveFilePicker?: (options?: {
    id?: string;
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<ExtendableFileSystemFileHandle>;
  showOpenFilePicker?: (options?: {
    id?: string;
    multiple?: boolean;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<ExtendableFileSystemFileHandle[]>;
}

export interface BackupStorageLike {
  length: number;
  key: (index: number) => string | null;
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const sanitizeBookmark = (raw: unknown): Bookmark | null => {
  if (!isRecord(raw)) return null;
  const surahId = Number(raw.surahId);
  const surahName = typeof raw.surahName === 'string' ? raw.surahName.trim() : '';
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114 || !surahName) {
    return null;
  }

  const bookmark: Bookmark = {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id : Math.random().toString(36).substring(7),
    surahId,
    surahName,
    fontSize: typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize) ? raw.fontSize : 16,
    timestamp: typeof raw.timestamp === 'number' && Number.isFinite(raw.timestamp) ? raw.timestamp : Date.now(),
  };

  if (typeof raw.verseNumber === 'number' && Number.isInteger(raw.verseNumber) && raw.verseNumber > 0) {
    bookmark.verseNumber = raw.verseNumber;
  }
  if (typeof raw.juzNumber === 'number' && Number.isInteger(raw.juzNumber) && raw.juzNumber >= 1 && raw.juzNumber <= 30) {
    bookmark.juzNumber = raw.juzNumber;
  }

  return bookmark;
};

const sanitizeFavoriteHadiths = (raw: unknown): number[] => {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<number>();
  for (const item of raw) {
    const id = Number(item);
    if (Number.isInteger(id) && id > 0) {
      unique.add(id);
    }
  }
  return Array.from(unique);
};

const sanitizeAzkarCounts = (raw: unknown): Record<string, Record<number, number>> => {
  if (!isRecord(raw)) return {};
  const result: Record<string, Record<number, number>> = {};
  for (const [storageKey, countsObj] of Object.entries(raw)) {
    if (!storageKey.startsWith(AZKAR_KEY_PREFIX) || !isRecord(countsObj)) continue;
    const cleanedCounts: Record<number, number> = {};
    for (const [zikrId, countVal] of Object.entries(countsObj)) {
      const id = Number(zikrId);
      const val = Number(countVal);
      if (Number.isInteger(id) && id >= 0 && Number.isFinite(val) && val >= 0) {
        cleanedCounts[id] = Math.floor(val);
      }
    }
    if (Object.keys(cleanedCounts).length > 0) {
      result[storageKey] = cleanedCounts;
    }
  }
  return result;
};

export function collectExtraStorage(storage?: BackupStorageLike | null): BackupExtraStorage {
  const azkarCounts: Record<string, Record<number, number>> = {};
  if (!storage) {
    return { azkarCounts, lastOpenedDate: null };
  }

  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key || !key.startsWith(AZKAR_KEY_PREFIX)) continue;
    try {
      const parsed = JSON.parse(storage.getItem(key) || '{}');
      if (isRecord(parsed)) {
        const cleaned = sanitizeAzkarCounts({ [key]: parsed })[key];
        if (cleaned) {
          azkarCounts[key] = cleaned;
        }
      }
    } catch {
      // Skip malformed entry
    }
  }

  const lastOpenedDate =
    storage.getItem(HEART_MESSAGE_DATE_KEY) || storage.getItem(LEGACY_HEART_MESSAGE_DATE_KEY) || null;

  return {
    azkarCounts,
    lastOpenedDate,
  };
}

export function createBackupPayload(params: {
  appState: BackupAppState;
  wirdState: BackupWirdState;
  extraStorage?: BackupExtraStorage;
  exportedAt?: string;
}): AppBackupPayload {
  return {
    app: BACKUP_APP_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    appState: {
      theme: params.appState.theme,
      fontSize: params.appState.fontSize,
      uiFontSize: params.appState.uiFontSize,
      ...(typeof params.appState.keepScreenAwake === 'boolean'
        ? { keepScreenAwake: params.appState.keepScreenAwake }
        : {}),
      lastReadSurah: params.appState.lastReadSurah,
      bookmarks: params.appState.bookmarks,
      favoriteHadiths: params.appState.favoriteHadiths,
    },
    wirdState: {
      settings: params.wirdState.settings,
      progress: params.wirdState.progress,
    },
    extraStorage: params.extraStorage ?? {
      azkarCounts: {},
      lastOpenedDate: null,
    },
  };
}

function sanitizeAudioPreferences(raw: unknown): BackupAudioPreferences | undefined {
  if (!isRecord(raw)) return undefined;
  const validReciterIds = new Set<string>(RECITERS.map((r) => r.id));
  const reciterId: ReciterId =
    typeof raw.reciterId === 'string' && validReciterIds.has(raw.reciterId)
      ? (raw.reciterId as ReciterId)
      : DEFAULT_RECITER_ID;
  const followRecitation =
    typeof raw.followRecitation === 'boolean' ? raw.followRecitation : true;
  const playbackRate =
    typeof raw.playbackRate === 'number' && Number.isFinite(raw.playbackRate)
      ? clampPlaybackRate(raw.playbackRate)
      : 1;
  const audioQuality =
    raw.audioQuality !== undefined ? normalizeAudioQuality(raw.audioQuality) : undefined;
  return {
    reciterId,
    followRecitation,
    playbackRate,
    ...(audioQuality !== undefined ? { audioQuality } : {}),
  };
}

export function parseAndValidateBackup(rawJson: string): AppBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
  }

  if (!isRecord(parsed) || parsed.app !== BACKUP_APP_ID) {
    throw new Error('هذا الملف لا يخص تطبيق دليل القرآن.');
  }

  if (typeof parsed.version !== 'number' || parsed.version > BACKUP_SCHEMA_VERSION) {
    throw new Error('إصدار النسخة الاحتياطية غير مدعوم.');
  }

  if (!isRecord(parsed.appState) || !isRecord(parsed.wirdState)) {
    throw new Error('بنية النسخة الاحتياطية غير مكتملة.');
  }

  const rawApp = parsed.appState;
  const rawWird = parsed.wirdState;

  if (!isRecord(rawWird.settings) || !isRecord(rawWird.progress)) {
    throw new Error('بيانات الورد اليومي غير مكتملة في الملف.');
  }

  const theme =
    rawApp.theme === 'light' || rawApp.theme === 'dark' || rawApp.theme === 'auto'
      ? rawApp.theme
      : 'auto';

  const fontSize =
    typeof rawApp.fontSize === 'number' && Number.isFinite(rawApp.fontSize)
      ? Math.min(48, Math.max(16, Math.round(rawApp.fontSize)))
      : 16;

  const uiFontSize =
    typeof rawApp.uiFontSize === 'number' && [16, 18, 20].includes(rawApp.uiFontSize)
      ? rawApp.uiFontSize
      : 16;

  const lastReadSurah =
    typeof rawApp.lastReadSurah === 'number' &&
    Number.isInteger(rawApp.lastReadSurah) &&
    rawApp.lastReadSurah >= 1 &&
    rawApp.lastReadSurah <= 114
      ? rawApp.lastReadSurah
      : null;

  const bookmarks = Array.isArray(rawApp.bookmarks)
    ? rawApp.bookmarks.map(sanitizeBookmark).filter((b): b is Bookmark => b !== null)
    : [];

  const favoriteHadiths = sanitizeFavoriteHadiths(rawApp.favoriteHadiths);

  const rawWirdSettings = rawWird.settings;
  const wirdMode = rawWirdSettings.mode === 'verses' || rawWirdSettings.mode === 'juz' ? rawWirdSettings.mode : 'juz';
  const wirdValue =
    typeof rawWirdSettings.value === 'number' && Number.isFinite(rawWirdSettings.value) && rawWirdSettings.value > 0
      ? rawWirdSettings.value
      : 1;
  const startDate =
    typeof rawWirdSettings.startDate === 'string' && rawWirdSettings.startDate.trim()
      ? rawWirdSettings.startDate
      : new Date().toISOString();

  const rawWirdProgress = rawWird.progress;
  const rawLastVerse = isRecord(rawWirdProgress.lastVerse) ? rawWirdProgress.lastVerse : { surah: 1, ayah: 0 };
  const lastVerseSurah = Number(rawLastVerse.surah);
  const lastVerseAyah = Number(rawLastVerse.ayah);

  const validLastVerse =
    Number.isInteger(lastVerseSurah) &&
    lastVerseSurah >= 1 &&
    lastVerseSurah <= 114 &&
    Number.isInteger(lastVerseAyah) &&
    lastVerseAyah >= 0
      ? { surah: lastVerseSurah, ayah: lastVerseAyah }
      : { surah: 1, ayah: 0 };

  const completedVerses =
    typeof rawWirdProgress.completedVerses === 'number' && Number.isFinite(rawWirdProgress.completedVerses)
      ? Math.max(0, Math.min(TOTAL_VERSES, Math.floor(rawWirdProgress.completedVerses)))
      : 0;

  const history = Array.isArray(rawWirdProgress.history)
    ? rawWirdProgress.history
        .filter((entry): entry is Record<string, unknown> => isRecord(entry))
        .map((entry) => ({
          date: typeof entry.date === 'string' ? entry.date : new Date().toISOString(),
          startSurah: Number(entry.startSurah) || 1,
          startAyah: Number(entry.startAyah) || 1,
          endSurah: Number(entry.endSurah) || 1,
          endAyah: Number(entry.endAyah) || 1,
          versesCount: Math.max(0, Number(entry.versesCount) || 0),
        }))
    : [];

  const progress: WirdProgress = {
    currentKhatmahId:
      typeof rawWirdProgress.currentKhatmahId === 'string' && rawWirdProgress.currentKhatmahId.trim()
        ? rawWirdProgress.currentKhatmahId
        : Math.random().toString(36).substring(7),
    lastVerse: validLastVerse,
    completedVerses,
    totalVerses: TOTAL_VERSES,
    isCompleted:
      typeof rawWirdProgress.isCompleted === 'boolean'
        ? rawWirdProgress.isCompleted
        : completedVerses >= TOTAL_VERSES,
    streak:
      typeof rawWirdProgress.streak === 'number' && Number.isFinite(rawWirdProgress.streak)
        ? Math.max(0, Math.floor(rawWirdProgress.streak))
        : 0,
    graceChances:
      typeof rawWirdProgress.graceChances === 'number' && Number.isFinite(rawWirdProgress.graceChances)
        ? Math.max(0, Math.floor(rawWirdProgress.graceChances))
        : 1,
    graceRecovery:
      typeof rawWirdProgress.graceRecovery === 'number' && Number.isFinite(rawWirdProgress.graceRecovery)
        ? Math.max(0, Math.floor(rawWirdProgress.graceRecovery))
        : 0,
    lastCompletedDate:
      typeof rawWirdProgress.lastCompletedDate === 'string' ? rawWirdProgress.lastCompletedDate : null,
    history,
  };

  const rawExtra = isRecord(parsed.extraStorage) ? parsed.extraStorage : {};
  const audioPreferences = sanitizeAudioPreferences(rawExtra.audioPreferences);

  return {
    app: BACKUP_APP_ID,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    appState: {
      theme,
      fontSize,
      uiFontSize,
      ...(typeof rawApp.keepScreenAwake === 'boolean'
        ? { keepScreenAwake: rawApp.keepScreenAwake }
        : {}),
      lastReadSurah,
      bookmarks,
      favoriteHadiths,
    },
    wirdState: {
      settings: {
        mode: wirdMode,
        value: wirdValue,
        startDate,
      },
      progress,
    },
    extraStorage: {
      azkarCounts: sanitizeAzkarCounts(rawExtra.azkarCounts),
      lastOpenedDate: typeof rawExtra.lastOpenedDate === 'string' ? rawExtra.lastOpenedDate : null,
      ...(audioPreferences ? { audioPreferences } : {}),
    },
  };
}

export function applyExtraStorage(extraStorage: BackupExtraStorage, storage?: BackupStorageLike | null): void {
  if (!storage) return;

  const existingAzkarKeys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && key.startsWith(AZKAR_KEY_PREFIX)) {
      existingAzkarKeys.push(key);
    }
  }
  for (const key of existingAzkarKeys) {
    storage.removeItem(key);
  }

  for (const [key, counts] of Object.entries(extraStorage.azkarCounts)) {
    storage.setItem(key, JSON.stringify(counts));
  }

  if (extraStorage.lastOpenedDate) {
    storage.setItem(HEART_MESSAGE_DATE_KEY, extraStorage.lastOpenedDate);
  } else {
    storage.removeItem(HEART_MESSAGE_DATE_KEY);
  }
}

export function collectLiveBackup(): AppBackupPayload {
  const appState = useStore.getState();
  const wirdState = useWirdStore.getState();
  const audioState = useAudioStore.getState();
  const storage = typeof window !== 'undefined' ? window.localStorage : undefined;

  return createBackupPayload({
    appState: {
      theme: appState.theme,
      fontSize: appState.fontSize,
      uiFontSize: appState.uiFontSize,
      keepScreenAwake: appState.keepScreenAwake,
      lastReadSurah: appState.lastReadSurah,
      bookmarks: appState.bookmarks,
      favoriteHadiths: appState.favoriteHadiths,
    },
    wirdState: {
      settings: wirdState.settings,
      progress: wirdState.progress,
    },
    extraStorage: {
      ...collectExtraStorage(storage),
      audioPreferences: {
        reciterId: audioState.reciterId,
        followRecitation: audioState.followRecitation,
        playbackRate: audioState.playbackRate,
        audioQuality: audioState.audioQuality,
      },
    },
  });
}

export function applyLiveBackup(payload: AppBackupPayload): void {
  useStore.getState().restoreBackup(payload.appState);
  useWirdStore.getState().restoreBackup(payload.wirdState);
  if (payload.extraStorage.audioPreferences) {
    const audioStore = useAudioStore.getState();
    audioStore.setReciterId(payload.extraStorage.audioPreferences.reciterId);
    audioStore.setFollowRecitation(payload.extraStorage.audioPreferences.followRecitation);
    audioStore.setPlaybackRate(payload.extraStorage.audioPreferences.playbackRate);
    if (payload.extraStorage.audioPreferences.audioQuality !== undefined) {
      audioStore.setAudioQuality(payload.extraStorage.audioPreferences.audioQuality);
    }
  }
  if (typeof window !== 'undefined') {
    applyExtraStorage(payload.extraStorage, window.localStorage);
    window.localStorage.setItem('theme-mode', payload.appState.theme);
  }
}

// --- IndexedDB single-file handle persistence ---

const openHandleDB = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
};

const getSavedFileHandle = async (): Promise<ExtendableFileSystemFileHandle | null> => {
  const db = await openHandleDB();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(IDB_HANDLE_KEY);
      req.onsuccess = () => {
        db.close();
        resolve((req.result as ExtendableFileSystemFileHandle | undefined) ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
};

const saveFileHandle = async (handle: ExtendableFileSystemFileHandle): Promise<boolean> => {
  const db = await openHandleDB();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      store.put(handle, IDB_HANDLE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
};

export const clearStoredBackupHandle = async (): Promise<void> => {
  const db = await openHandleDB();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        tx.objectStore(IDB_STORE_NAME).delete(IDB_HANDLE_KEY);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  if (typeof window !== 'undefined') {
    const existing = getStoredBackupMeta();
    if (existing) {
      saveBackupMeta({ ...existing, hasLinkedHandle: false });
    }
  }
};

export function getStoredBackupMeta(): BackupMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BACKUP_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed) || typeof parsed.fileName !== 'string' || typeof parsed.lastBackupAt !== 'string') {
      return null;
    }
    return {
      fileName: parsed.fileName,
      lastBackupAt: parsed.lastBackupAt,
      hasLinkedHandle: Boolean(parsed.hasLinkedHandle),
    };
  } catch {
    return null;
  }
}

function saveBackupMeta(meta: BackupMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BACKUP_META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
}

export function isSingleFilePickerSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as PickerWindow;
  return typeof w.showSaveFilePicker === 'function';
}

const ensureReadWritePermission = async (handle: ExtendableFileSystemFileHandle): Promise<boolean> => {
  try {
    if (typeof handle.queryPermission === 'function') {
      const current = await handle.queryPermission({ mode: 'readwrite' });
      if (current === 'granted') return true;
    }
    if (typeof handle.requestPermission === 'function') {
      const requested = await handle.requestPermission({ mode: 'readwrite' });
      return requested === 'granted';
    }
    return true;
  } catch {
    return false;
  }
};

const writeJsonToHandle = async (handle: ExtendableFileSystemFileHandle, json: string): Promise<void> => {
  const writable = await handle.createWritable();
  try {
    await writable.write(json);
  } finally {
    await writable.close();
  }
};

const triggerBrowserDownload = (json: string, fileName: string = BACKUP_FILENAME): void => {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export async function exportBackupToSingleFile(options?: { forcePickNew?: boolean }): Promise<ExportBackupResult> {
  const payload = collectLiveBackup();
  const json = JSON.stringify(payload, null, 2);
  const pickerWindow = window as PickerWindow;

  if (typeof pickerWindow.showSaveFilePicker === 'function') {
    // 1. Try overwriting the previously linked single file if available
    if (!options?.forcePickNew) {
      const savedHandle = await getSavedFileHandle();
      if (savedHandle) {
        try {
          const granted = await ensureReadWritePermission(savedHandle);
          if (granted) {
            await writeJsonToHandle(savedHandle, json);
            saveBackupMeta({
              fileName: savedHandle.name || BACKUP_FILENAME,
              lastBackupAt: payload.exportedAt,
              hasLinkedHandle: true,
            });
            return {
              status: 'overwritten',
              fileName: savedHandle.name || BACKUP_FILENAME,
              exportedAt: payload.exportedAt,
            };
          }
        } catch (err) {
          const name = (err as Error)?.name;
          if (name !== 'NotFoundError' && name !== 'NotAllowedError' && name !== 'InvalidStateError') {
            // Unexpected write error -> allow re-picking below
          }
          await clearStoredBackupHandle();
        }
      }
    }

    // 2. First time or file missing: let user pick the single backup file once
    try {
      const newHandle = await pickerWindow.showSaveFilePicker({
        id: 'dalel-quran-backup',
        suggestedName: BACKUP_FILENAME,
        types: [
          {
            description: 'ملف نسخة احتياطية لتطبيق دليل القرآن',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });

      await writeJsonToHandle(newHandle, json);
      const saved = await saveFileHandle(newHandle);
      const fileName = newHandle.name || BACKUP_FILENAME;
      saveBackupMeta({
        fileName,
        lastBackupAt: payload.exportedAt,
        hasLinkedHandle: saved,
      });

      return {
        status: 'created',
        fileName,
        exportedAt: payload.exportedAt,
      };
    } catch (err) {
      const errName = (err as Error)?.name;
      if (errName === 'AbortError') {
        return { status: 'cancelled', fileName: BACKUP_FILENAME };
      }
      // SecurityError inside cross-origin iframe or unsupported mobile context falls through to download fallback
    }
  }

  // Fallback for mobile browsers without File System Access API
  triggerBrowserDownload(json, BACKUP_FILENAME);
  saveBackupMeta({
    fileName: BACKUP_FILENAME,
    lastBackupAt: payload.exportedAt,
    hasLinkedHandle: false,
  });

  return {
    status: 'downloaded',
    fileName: BACKUP_FILENAME,
    exportedAt: payload.exportedAt,
  };
}

const pickFileViaInput = (): Promise<File | null> =>
  new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.style.display = 'none';

    let settled = false;
    const finish = (file: File | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('focus', handleFocus);
      if (input.parentNode) {
        input.parentNode.removeChild(input);
      }
      resolve(file);
    };

    const handleFocus = () => {
      window.setTimeout(() => {
        if (!settled) {
          finish(input.files?.[0] ?? null);
        }
      }, 400);
    };

    input.addEventListener('change', () => {
      finish(input.files?.[0] ?? null);
    });

    document.body.appendChild(input);
    window.addEventListener('focus', handleFocus, { once: true });
    input.click();
  });

export async function importBackupFromFile(): Promise<ImportBackupResult> {
  const pickerWindow = window as PickerWindow;

  if (typeof pickerWindow.showOpenFilePicker === 'function') {
    try {
      const handles = await pickerWindow.showOpenFilePicker({
        id: 'dalel-quran-backup',
        multiple: false,
        types: [
          {
            description: 'ملف نسخة احتياطية لتطبيق دليل القرآن',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });

      const handle = handles?.[0];
      if (!handle) {
        return { status: 'cancelled' };
      }

      const file = await handle.getFile();
      const rawText = await file.text();
      const payload = parseAndValidateBackup(rawText);
      applyLiveBackup(payload);

      // Link imported file for future in-place overwrites if write permission is granted
      let linkedForOverwrite = false;
      if (typeof pickerWindow.showSaveFilePicker === 'function') {
        const writableGranted = await ensureReadWritePermission(handle);
        if (writableGranted) {
          linkedForOverwrite = await saveFileHandle(handle);
        }
      }

      saveBackupMeta({
        fileName: handle.name || file.name || BACKUP_FILENAME,
        lastBackupAt: payload.exportedAt,
        hasLinkedHandle: linkedForOverwrite,
      });

      return {
        status: 'imported',
        fileName: handle.name || file.name,
        payload,
        linkedForOverwrite,
      };
    } catch (err) {
      const errName = (err as Error)?.name;
      if (errName === 'AbortError') {
        return { status: 'cancelled' };
      }
      // Non-SecurityError (like JSON/validation error) should propagate to show message
      if (errName !== 'SecurityError' && errName !== 'NotAllowedError') {
        throw err;
      }
    }
  }

  // Fallback <input type="file">
  const file = await pickFileViaInput();
  if (!file) {
    return { status: 'cancelled' };
  }

  const rawText = await file.text();
  const payload = parseAndValidateBackup(rawText);
  applyLiveBackup(payload);

  const existingMeta = getStoredBackupMeta();
  saveBackupMeta({
    fileName: file.name || BACKUP_FILENAME,
    lastBackupAt: payload.exportedAt,
    hasLinkedHandle: existingMeta?.hasLinkedHandle ?? false,
  });

  return {
    status: 'imported',
    fileName: file.name,
    payload,
    linkedForOverwrite: false,
  };
}
