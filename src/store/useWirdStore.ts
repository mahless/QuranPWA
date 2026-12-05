import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import { WirdSettings, WirdProgress, WirdVerse } from '../types/wird';
import { getGlobalVerseIndex, TOTAL_VERSES, getVerseFromGlobalIndex } from '../utils/wirdUtils';

const safeWirdStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // Ignore storage quota / private mode failures
    }
  },
  removeItem: (name: string): void => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      // Ignore storage failures
    }
  },
};

interface WirdState {
  settings: WirdSettings;
  progress: WirdProgress;
  setSettings: (settings: Partial<WirdSettings>) => void;
  markAsRead: (lastVerse: WirdVerse) => void;
  resetKhatmah: () => void;
  getEstimatedEndDate: () => string;
  restoreBackup: (data: { settings: WirdSettings; progress: WirdProgress }) => void;
}

const DEFAULT_SETTINGS: WirdSettings = {
  mode: 'juz',
  value: 1,
  startDate: new Date().toISOString()
};

const DEFAULT_PROGRESS: WirdProgress = {
  currentKhatmahId: Math.random().toString(36).substring(7),
  lastVerse: { surah: 1, ayah: 0 }, // 1:0 means hasn't started yet
  completedVerses: 0,
  totalVerses: TOTAL_VERSES,
  isCompleted: false,
  streak: 0,
  graceChances: 1,
  graceRecovery: 0,
  lastCompletedDate: null,
  history: []
};

export const useWirdStore = create<WirdState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      progress: DEFAULT_PROGRESS,

      setSettings: (newSettings) => set((state) => ({
        settings: { ...state.settings, ...newSettings }
      })),

      markAsRead: (lastVerse) => {
        const state = get();
        const globalIndex = getGlobalVerseIndex(lastVerse.surah, lastVerse.ayah);
        
        let newStreak = state.progress.streak;
        let newGraceChances = state.progress.graceChances ?? 1;
        let newGraceRecovery = state.progress.graceRecovery ?? 0;

        if (state.progress.lastCompletedDate) {
          const lastDate = new Date(state.progress.lastCompletedDate);
          if (!Number.isNaN(lastDate.getTime())) {
            const todayDate = new Date();
            lastDate.setHours(0, 0, 0, 0);
            todayDate.setHours(0, 0, 0, 0);

            const diffTime = todayDate.getTime() - lastDate.getTime();
            const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

            if (diffDays <= 0) {
              // Already read today (or clock shifted backward), keep streak
            } else if (diffDays === 1) {
              newStreak += 1;
              if (newGraceChances < 1) {
                newGraceRecovery += 1;
                if (newGraceRecovery >= 3) {
                  newGraceChances = 1;
                  newGraceRecovery = 0;
                }
              } else {
                newGraceRecovery = 0;
              }
            } else if (diffDays === 2) {
              if (newGraceChances > 0) {
                newGraceChances -= 1;
                newStreak += 1;
                newGraceRecovery = 1;
              } else {
                const nearestStation = Math.floor(state.progress.streak / 15) * 15;
                newStreak = nearestStation + 1;
                newGraceChances = 0;
                newGraceRecovery = 1;
              }
            } else {
              const nearestStation = Math.floor(state.progress.streak / 15) * 15;
              newStreak = nearestStation + 1;
              newGraceChances = 0;
              newGraceRecovery = 1;
            }
          } else {
            newStreak = Math.max(1, newStreak);
          }
        } else {
          newStreak = 1;
          newGraceChances = 1;
          newGraceRecovery = 0;
        }

        const isCompleted = globalIndex >= TOTAL_VERSES;
        const startVerse = getVerseFromGlobalIndex(Math.min(TOTAL_VERSES, state.progress.completedVerses + 1));

        set((state) => ({
          progress: {
            ...state.progress,
            lastVerse,
            completedVerses: globalIndex,
            isCompleted,
            streak: newStreak,
            graceChances: newGraceChances,
            graceRecovery: newGraceRecovery,
            lastCompletedDate: new Date().toISOString(),
            history: [
              {
                date: new Date().toISOString(),
                startSurah: startVerse.surah,
                startAyah: startVerse.ayah,
                endSurah: lastVerse.surah,
                endAyah: lastVerse.ayah,
                versesCount: Math.max(0, globalIndex - state.progress.completedVerses)
              },
              ...state.progress.history
            ]
          }
        }));

        try {
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            navigator.vibrate(50);
          }
        } catch {
          // Ignore unsupported vibration environments
        }
      },

      resetKhatmah: () => set({
        progress: {
          ...DEFAULT_PROGRESS,
          currentKhatmahId: Math.random().toString(36).substring(7)
        }
      }),

      getEstimatedEndDate: () => {
        const state = get();
        const remainingVerses = Math.max(0, TOTAL_VERSES - state.progress.completedVerses);
        
        let dailyVerses: number;
        if (state.settings.mode === 'verses') {
          dailyVerses = Math.max(1, state.settings.value);
        } else {
          dailyVerses = Math.max(1, (TOTAL_VERSES / 30) * state.settings.value);
        }

        const daysRemaining = Math.ceil(remainingVerses / dailyVerses);
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + daysRemaining);
        
        return endDate.toLocaleDateString('ar-EG', { 
          year: 'numeric', 
          month: 'long', 
          day: 'numeric' 
        });
      },

      restoreBackup: (data) => set({
        settings: data.settings,
        progress: data.progress
      })
    }),
    {
      name: 'quran_wird_progress',
      storage: createJSONStorage(() => safeWirdStorage),
    }
  )
);
