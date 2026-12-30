import { create } from 'zustand';
import { persist, createJSONStorage, StateStorage } from 'zustand/middleware';
import { readWithLegacyMigration } from '../utils/pwaUtils';
import { removeFavoriteHadithId, toggleFavoriteHadithId } from '../utils/hadithFavorites';

// Web storage adapter with seamless migration from legacy Capacitor Preferences key
const webStorage: StateStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === 'undefined') return null;
    return readWithLegacyMigration(window.localStorage, name);
  },
  setItem: (name: string, value: string): void => {
    try {
      localStorage.setItem(name, value);
    } catch (e) {
      console.error('Failed to save state:', e);
    }
  },
  removeItem: (name: string): void => {
    try {
      localStorage.removeItem(name);
    } catch {}
  },
};

export interface Bookmark {
  id: string;
  surahId: number;
  surahName: string;
  verseNumber?: number;
  juzNumber?: number;
  fontSize: number;
  timestamp: number;
}

interface AppState {
  theme: 'light' | 'dark' | 'auto';
  fontSize: number;
  uiFontSize: number;
  keepScreenAwake: boolean;
  lastReadSurah: number | null;
  bookmarks: Bookmark[];
  favoriteHadiths: number[];
  searchQuery: string;
  setTheme: (theme: 'light' | 'dark' | 'auto') => void;
  setFontSize: (size: number) => void;
  setUiFontSize: (size: number) => void;
  setKeepScreenAwake: (enabled: boolean) => void;
  setLastReadSurah: (surahNumber: number) => void;
  setSearchQuery: (query: string) => void;
  addBookmark: (bookmark: Omit<Bookmark, 'id' | 'timestamp' | 'fontSize'>) => void;
  removeBookmark: (id: string) => void;
  isBookmarked: (surahId: number, verseNumber?: number, juzNumber?: number) => boolean;
  toggleFavoriteHadith: (hadithId: number) => void;
  removeFavoriteHadith: (hadithId: number) => void;
  isHadithFavorite: (hadithId: number) => boolean;
  modalCount: number;
  incrementModalCount: () => void;
  decrementModalCount: () => void;
  resetModalCount: () => void;
  offlineBannerDismissed: boolean;
  dismissOfflineBanner: () => void;
  showOfflineBanner: () => void;
  floatingInstallDismissed: boolean;
  dismissFloatingInstall: () => void;
  restoreBackup: (data: {
    theme: 'light' | 'dark' | 'auto';
    fontSize: number;
    uiFontSize: number;
    keepScreenAwake?: boolean;
    lastReadSurah: number | null;
    bookmarks: Bookmark[];
    favoriteHadiths: number[];
  }) => void;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      theme: 'auto',
      fontSize: 24,
      uiFontSize: 16,
      keepScreenAwake: true,
      lastReadSurah: null,
      bookmarks: [],
      favoriteHadiths: [],
      searchQuery: '',
      setTheme: (theme) => set({ theme }),
      setFontSize: (size) => set({ fontSize: size }),
      setUiFontSize: (size) => set({ uiFontSize: size }),
      setKeepScreenAwake: (enabled) => set({ keepScreenAwake: enabled }),
      setLastReadSurah: (surahNumber) => set({ lastReadSurah: surahNumber }),
      setSearchQuery: (query) => set({ searchQuery: query }),
      addBookmark: (bookmark) => {
        const exists = get().bookmarks.some(
          b => b.surahId === bookmark.surahId && b.verseNumber === bookmark.verseNumber && b.juzNumber === bookmark.juzNumber
        );
        if (exists) return;

        const newBookmark: Bookmark = {
          ...bookmark,
          id: Math.random().toString(36).substring(7),
          fontSize: get().fontSize,
          timestamp: Date.now(),
        };
        set((state) => ({
          bookmarks: [newBookmark, ...state.bookmarks],
        }));
      },
      removeBookmark: (id) => set((state) => ({
        bookmarks: state.bookmarks.filter((b) => b.id !== id),
      })),
      isBookmarked: (surahId, verseNumber, juzNumber) => {
        return get().bookmarks.some(
          (b) => b.surahId === surahId && b.verseNumber === verseNumber && b.juzNumber === juzNumber
        );
      },
      toggleFavoriteHadith: (hadithId) => set((state) => ({
        favoriteHadiths: toggleFavoriteHadithId(state.favoriteHadiths, hadithId),
      })),
      removeFavoriteHadith: (hadithId) => set((state) => ({
        favoriteHadiths: removeFavoriteHadithId(state.favoriteHadiths, hadithId),
      })),
      isHadithFavorite: (hadithId) => get().favoriteHadiths.includes(hadithId),
      modalCount: 0,
      incrementModalCount: () => set((state) => ({ modalCount: state.modalCount + 1 })),
      decrementModalCount: () => set((state) => ({ modalCount: Math.max(0, state.modalCount - 1) })),
      resetModalCount: () => set({ modalCount: 0 }),
      offlineBannerDismissed: false,
      dismissOfflineBanner: () => set({ offlineBannerDismissed: true }),
      showOfflineBanner: () => set({ offlineBannerDismissed: false }),
      floatingInstallDismissed:
        typeof window !== 'undefined'
          ? (() => {
              try {
                return window.sessionStorage.getItem('pwa_floating_install_dismissed') === '1';
              } catch {
                return false;
              }
            })()
          : false,
      dismissFloatingInstall: () => {
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage.setItem('pwa_floating_install_dismissed', '1');
          } catch {
            // Ignore restricted sessionStorage
          }
        }
        set({ floatingInstallDismissed: true });
      },
      restoreBackup: (data) => set((state) => ({
        theme: data.theme,
        fontSize: data.fontSize,
        uiFontSize: data.uiFontSize,
        keepScreenAwake:
          typeof data.keepScreenAwake === 'boolean'
            ? data.keepScreenAwake
            : state.keepScreenAwake,
        lastReadSurah: data.lastReadSurah,
        bookmarks: data.bookmarks,
        favoriteHadiths: data.favoriteHadiths,
      })),
    }),
    {
      name: 'quran-guide-storage',
      storage: createJSONStorage(() => webStorage),
      partialize: (state) => {
        const {
          modalCount,
          incrementModalCount,
          decrementModalCount,
          resetModalCount,
          offlineBannerDismissed,
          dismissOfflineBanner,
          showOfflineBanner,
          floatingInstallDismissed,
          dismissFloatingInstall,
          restoreBackup,
          ...persistedState
        } = state;
        return persistedState;
      },
    }
  )
);
