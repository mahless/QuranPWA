import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  AudioFormat,
  AudioQuality,
  AyahTiming,
  DEFAULT_AUDIO_QUALITY,
  DEFAULT_RECITER_ID,
  PlaybackRange,
  PlaybackRate,
  ReciterId,
  RepeatMode,
  RepeatRange,
  SleepTimerMode,
  clampPlaybackRate,
  normalizeAudioQuality,
} from '../utils/quranAudioUtils';
import {
  BulkDownloadScope,
  BulkDownloadStatus,
} from '../utils/bulkDownloadUtils';
import {
  DownloadedSurahRecord,
  loadDownloadedMetadata,
} from '../services/quranAudioOffline';

export interface BulkDownloadState {
  status: BulkDownloadStatus;
  reciterId: ReciterId | null;
  scope: BulkDownloadScope | null;
  format: AudioFormat | null;
  targetSurahIds: number[];
  completedCount: number;
  totalCount: number;
  failedSurahIds: number[];
  currentSurahId: number | null;
  currentSurahProgress: number;
  error: string | null;
}

export const INITIAL_BULK_DOWNLOAD_STATE: BulkDownloadState = {
  status: 'idle',
  reciterId: null,
  scope: null,
  format: null,
  targetSurahIds: [],
  completedCount: 0,
  totalCount: 0,
  failedSurahIds: [],
  currentSurahId: null,
  currentSurahProgress: 0,
  error: null,
};

interface AudioState {
  // Persisted preferences
  reciterId: ReciterId;
  followRecitation: boolean;
  playbackRate: PlaybackRate;
  audioQuality: AudioQuality;

  // Ephemeral playback state
  isOpen: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  currentSurahId: number | null;
  currentAyah: number | null;
  currentTime: number;
  duration: number;
  timings: AyahTiming[];
  timingsAvailable: boolean;
  playbackRange: PlaybackRange | null;
  isPlayingFromOfflineCache: boolean;

  // Modals & layout
  isReciterModalOpen: boolean;
  isOptionsModalOpen: boolean;
  isDownloadManagerOpen: boolean;
  surahDownloadModalId: number | null;
  isPlayerCollapsed: boolean;

  // Repeat for memorization
  repeatMode: RepeatMode;
  repeatLimit: number; // 0 = infinite, >0 = total plays
  repeatRemaining: number;
  repeatRange: RepeatRange | null;

  // Sleep timer
  sleepTimerMode: SleepTimerMode;
  sleepTimerEndsAt: number | null;

  // Offline downloads
  downloadedMap: Record<string, DownloadedSurahRecord>;
  downloadingKey: string | null;
  downloadProgress: number;
  downloadError: string | null;
  bulkDownload: BulkDownloadState;

  // State setters
  setReciterId: (id: ReciterId) => void;
  setFollowRecitation: (enabled: boolean) => void;
  setPlaybackRate: (rate: PlaybackRate) => void;
  setAudioQuality: (quality: AudioQuality) => void;
  setReciterModalOpen: (open: boolean) => void;
  setOptionsModalOpen: (open: boolean) => void;
  setDownloadManagerOpen: (open: boolean) => void;
  setSurahDownloadModalId: (surahId: number | null) => void;
  setPlayerCollapsed: (collapsed: boolean) => void;
  patchBulkDownload: (partial: Partial<BulkDownloadState>) => void;
  patchPlayback: (
    partial: Partial<
      Omit<
        AudioState,
        | 'setReciterId'
        | 'setFollowRecitation'
        | 'setPlaybackRate'
        | 'setAudioQuality'
        | 'setReciterModalOpen'
        | 'setOptionsModalOpen'
        | 'setDownloadManagerOpen'
        | 'setSurahDownloadModalId'
        | 'setPlayerCollapsed'
        | 'patchBulkDownload'
        | 'patchPlayback'
        | 'resetPlayback'
      >
    >
  ) => void;
  resetPlayback: () => void;
}

export const useAudioStore = create<AudioState>()(
  persist(
    (set) => ({
      reciterId: DEFAULT_RECITER_ID,
      followRecitation: true,
      playbackRate: 1,
      audioQuality: DEFAULT_AUDIO_QUALITY,

      isOpen: false,
      isPlaying: false,
      isLoading: false,
      error: null,
      currentSurahId: null,
      currentAyah: null,
      currentTime: 0,
      duration: 0,
      timings: [],
      timingsAvailable: false,
      playbackRange: null,
      isPlayingFromOfflineCache: false,

      isReciterModalOpen: false,
      isOptionsModalOpen: false,
      isDownloadManagerOpen: false,
      surahDownloadModalId: null,
      isPlayerCollapsed: false,

      repeatMode: 'none',
      repeatLimit: 0,
      repeatRemaining: 0,
      repeatRange: null,

      sleepTimerMode: 'off',
      sleepTimerEndsAt: null,

      downloadedMap: loadDownloadedMetadata(),
      downloadingKey: null,
      downloadProgress: 0,
      downloadError: null,
      bulkDownload: { ...INITIAL_BULK_DOWNLOAD_STATE },

      setReciterId: (reciterId) => set({ reciterId }),
      setFollowRecitation: (followRecitation) => set({ followRecitation }),
      setPlaybackRate: (rate) => set({ playbackRate: clampPlaybackRate(rate) }),
      setAudioQuality: (quality) => set({ audioQuality: normalizeAudioQuality(quality) }),
      setReciterModalOpen: (isReciterModalOpen) => set({ isReciterModalOpen }),
      setOptionsModalOpen: (isOptionsModalOpen) => set({ isOptionsModalOpen }),
      setDownloadManagerOpen: (isDownloadManagerOpen) => set({ isDownloadManagerOpen }),
      setSurahDownloadModalId: (surahDownloadModalId) => set({ surahDownloadModalId }),
      setPlayerCollapsed: (isPlayerCollapsed) => set({ isPlayerCollapsed }),
      patchBulkDownload: (partial) =>
        set((state) => ({ bulkDownload: { ...state.bulkDownload, ...partial } })),
      patchPlayback: (partial) => set((state) => ({ ...state, ...partial })),
      resetPlayback: () =>
        set({
          isOpen: false,
          isPlaying: false,
          isLoading: false,
          error: null,
          currentSurahId: null,
          currentAyah: null,
          currentTime: 0,
          duration: 0,
          timings: [],
          timingsAvailable: false,
          playbackRange: null,
          isPlayingFromOfflineCache: false,
          isReciterModalOpen: false,
          isOptionsModalOpen: false,
          isPlayerCollapsed: false,
          repeatMode: 'none',
          repeatLimit: 0,
          repeatRemaining: 0,
          repeatRange: null,
          sleepTimerMode: 'off',
          sleepTimerEndsAt: null,
        }),
    }),
    {
      name: 'quran-audio-preferences',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        reciterId: state.reciterId,
        followRecitation: state.followRecitation,
        playbackRate: state.playbackRate,
        audioQuality: state.audioQuality,
      }),
    }
  )
);
