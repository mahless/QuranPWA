import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExtraStorage,
  applyLiveBackup,
  BACKUP_APP_ID,
  BACKUP_FILENAME,
  BACKUP_SCHEMA_VERSION,
  BackupStorageLike,
  collectExtraStorage,
  collectLiveBackup,
  createBackupPayload,
  parseAndValidateBackup,
} from './backupUtils';
import { useStore } from '../store/useStore';
import { useWirdStore } from '../store/useWirdStore';

function createMemoryStorage(initial: Record<string, string> = {}): BackupStorageLike {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test('createBackupPayload and parseAndValidateBackup round-trip full app, wird, and azkar state', () => {
  const storage = createMemoryStorage({
    'azkar_counts_quick_morning_2026-12-04': JSON.stringify({ 1: 1, 2: 3 }),
    last_opened_date: '2026-12-04',
    unrelated_key: 'keep-me',
  });

  const extra = collectExtraStorage(storage);
  const payload = createBackupPayload({
    exportedAt: '2026-12-04T08:00:00.000Z',
    appState: {
      theme: 'dark',
      fontSize: 28,
      uiFontSize: 18,
      lastReadSurah: 18,
      bookmarks: [
        {
          id: 'bm1',
          surahId: 18,
          surahName: 'الكهف',
          verseNumber: 10,
          fontSize: 28,
          timestamp: 1700000000000,
        },
      ],
      favoriteHadiths: [12, 45, 108],
    },
    wirdState: {
      settings: {
        mode: 'juz',
        value: 4,
        startDate: '2026-11-01T00:00:00.000Z',
      },
      progress: {
        currentKhatmahId: 'khatmah-1',
        lastVerse: { surah: 2, ayah: 141 },
        completedVerses: 148,
        totalVerses: 6236,
        isCompleted: false,
        streak: 9,
        graceChances: 1,
        graceRecovery: 0,
        lastCompletedDate: '2026-12-03T18:00:00.000Z',
        history: [
          {
            date: '2026-12-03T18:00:00.000Z',
            startSurah: 1,
            startAyah: 1,
            endSurah: 2,
            endAyah: 141,
            versesCount: 148,
          },
        ],
      },
    },
    extraStorage: extra,
  });

  assert.equal(BACKUP_FILENAME, 'quran-guide-backup.json');
  assert.equal(payload.app, BACKUP_APP_ID);
  assert.equal(payload.version, BACKUP_SCHEMA_VERSION);

  const restored = parseAndValidateBackup(JSON.stringify(payload));
  assert.deepEqual(restored, payload);
});

test('parseAndValidateBackup rejects corrupted JSON, foreign files, and unsupported versions', () => {
  assert.throws(() => parseAndValidateBackup('{not-json'), /غير صالح/);
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify({ app: 'other-app', version: 1 })),
    /دليل القرآن/
  );
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify({ app: BACKUP_APP_ID, version: 999 })),
    /غير مدعوم/
  );
  assert.throws(
    () => parseAndValidateBackup(JSON.stringify({ app: BACKUP_APP_ID, version: 1, appState: {} })),
    /غير مكتملة/
  );
});

test('parseAndValidateBackup sanitizes malformed bookmark entries and deduplicates favorite hadiths', () => {
  const dirty = {
    app: BACKUP_APP_ID,
    version: 1,
    exportedAt: '2026-12-04T08:00:00.000Z',
    appState: {
      theme: 'invalid-theme',
      fontSize: 999,
      uiFontSize: 22,
      lastReadSurah: 200,
      bookmarks: [
        { id: 'ok', surahId: 2, surahName: 'البقرة', verseNumber: 255, fontSize: 22, timestamp: 123 },
        { id: 'bad', surahId: 999, surahName: 'خطأ', fontSize: 16, timestamp: 123 },
      ],
      favoriteHadiths: [5, 5, -2, '7', 0],
      notificationsEnabled: false,
      notificationTime: 'invalid',
    },
    wirdState: {
      settings: { mode: 'juz', value: 1, startDate: '2026-12-01T00:00:00.000Z' },
      progress: {
        currentKhatmahId: 'k1',
        lastVerse: { surah: 1, ayah: 7 },
        completedVerses: 7,
        totalVerses: 6236,
        isCompleted: false,
        streak: 1,
        graceChances: 1,
        graceRecovery: 0,
        lastCompletedDate: null,
        history: [],
      },
    },
  };

  const validated = parseAndValidateBackup(JSON.stringify(dirty));
  assert.equal(validated.appState.theme, 'auto');
  assert.equal(validated.appState.fontSize, 48);
  assert.equal(validated.appState.uiFontSize, 16);
  assert.equal(validated.appState.lastReadSurah, null);
  assert.equal(validated.appState.bookmarks.length, 1);
  assert.equal(validated.appState.bookmarks[0].surahName, 'البقرة');
  assert.deepEqual(validated.appState.favoriteHadiths, [5, 7]);
});

test('applyExtraStorage replaces stale azkar keys while preserving unrelated keys', () => {
  const storage = createMemoryStorage({
    'azkar_counts_sleep_evening_2026-12-01': JSON.stringify({ 100: 1 }),
    unrelated_pref: 'stay',
  });

  applyExtraStorage(
    {
      azkarCounts: {
        'azkar_counts_quick_morning_2026-12-04': { 1: 1, 2: 3 },
      },
      lastOpenedDate: '2026-12-04',
    },
    storage
  );

  assert.equal(storage.getItem('azkar_counts_sleep_evening_2026-12-01'), null);
  assert.equal(
    storage.getItem('azkar_counts_quick_morning_2026-12-04'),
    JSON.stringify({ 1: 1, 2: 3 })
  );
  assert.equal(storage.getItem('last_opened_date'), '2026-12-04');
  assert.equal(storage.getItem('unrelated_pref'), 'stay');
});

test('collectLiveBackup and applyLiveBackup synchronize Zustand stores accurately', () => {
  useStore.getState().setTheme('dark');
  useStore.getState().setUiFontSize(20);
  useStore.getState().addBookmark({ surahId: 36, surahName: 'يس', verseNumber: 1 });
  useStore.getState().toggleFavoriteHadith(25);
  useWirdStore.getState().setSettings({ mode: 'juz', value: 6 });
  useWirdStore.getState().markAsRead({ surah: 2, ayah: 50 });

  const exported = collectLiveBackup();

  // Reset live stores to different values
  useStore.getState().restoreBackup({
    theme: 'light',
    fontSize: 16,
    uiFontSize: 16,
    lastReadSurah: null,
    bookmarks: [],
    favoriteHadiths: [],
  });
  useWirdStore.getState().resetKhatmah();

  assert.equal(useStore.getState().bookmarks.length, 0);
  assert.equal(useWirdStore.getState().progress.completedVerses, 0);

  // Restore exported backup
  applyLiveBackup(exported);

  assert.equal(useStore.getState().theme, 'dark');
  assert.equal(useStore.getState().uiFontSize, 20);
  assert.equal(useStore.getState().bookmarks[0]?.surahId, 36);
  assert.deepEqual(useStore.getState().favoriteHadiths, [25]);
  assert.equal(useWirdStore.getState().settings.value, 6);
  assert.ok(useWirdStore.getState().progress.completedVerses > 0);
});

test('backup preserves keepScreenAwake and audioPreferences and sanitizes invalid values', () => {
  const payload = createBackupPayload({
    exportedAt: '2026-12-30T10:00:00.000Z',
    appState: {
      theme: 'light',
      fontSize: 24,
      uiFontSize: 16,
      keepScreenAwake: false,
      lastReadSurah: 1,
      bookmarks: [],
      favoriteHadiths: [],
    },
    wirdState: {
      settings: { mode: 'juz', value: 1, startDate: '2026-12-01T00:00:00.000Z' },
      progress: {
        currentKhatmahId: 'k-audio',
        lastVerse: { surah: 1, ayah: 1 },
        completedVerses: 1,
        totalVerses: 6236,
        isCompleted: false,
        streak: 1,
        graceChances: 1,
        graceRecovery: 0,
        lastCompletedDate: null,
        history: [],
      },
    },
    extraStorage: {
      azkarCounts: {},
      lastOpenedDate: null,
      audioPreferences: {
        reciterId: 'husary',
        followRecitation: false,
        playbackRate: 1.25,
        audioQuality: 'standard',
      },
    },
  });

  const roundTripped = parseAndValidateBackup(JSON.stringify(payload));
  assert.equal(roundTripped.appState.keepScreenAwake, false);
  assert.deepEqual(roundTripped.extraStorage.audioPreferences, {
    reciterId: 'husary',
    followRecitation: false,
    playbackRate: 1.25,
    audioQuality: 'standard',
  });

  const dirty = JSON.parse(JSON.stringify(payload));
  dirty.extraStorage.audioPreferences = {
    reciterId: 'unknown_reciter',
    followRecitation: 'yes',
    playbackRate: 99,
    audioQuality: 'flac',
  };
  const sanitized = parseAndValidateBackup(JSON.stringify(dirty));
  assert.equal(sanitized.extraStorage.audioPreferences?.reciterId, 'minshawi');
  assert.equal(sanitized.extraStorage.audioPreferences?.followRecitation, true);
  assert.equal(sanitized.extraStorage.audioPreferences?.playbackRate, 1.5);
  assert.equal(sanitized.extraStorage.audioPreferences?.audioQuality, 'data_saver');
});

