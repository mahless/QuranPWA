import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import BottomNav from './components/BottomNav';
import ScrollToTop from './components/ScrollToTop';
import ScrollToTopButton from './components/ScrollToTopButton';
import HistoryGuard from './components/HistoryGuard';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { UpdateBanner } from './components/UpdateBanner';
import { BottomOverlayStack } from './components/BottomOverlayStack';
import { useStore } from './store/useStore';
import { syncOfflineAssets } from './utils/offlineCache';
import { isChunkLoadErrorMessage, recoverFromChunkError } from './utils/pwaUpdate';
import { useWakeLock } from './hooks/useWakeLock';
import { isReadingRoute } from './utils/wakeLockUtils';
import QuranAudioPlayer from './components/QuranAudioPlayer';
import ReciterPickerModal from './components/ReciterPickerModal';
import AudioOptionsModal from './components/AudioOptionsModal';
import SurahDownloadModal from './components/SurahDownloadModal';
import DownloadsManagerModal from './components/DownloadsManagerModal';
import { useAudioStore } from './store/useAudioStore';

let devReloadScheduled = false;
const devImporters: Array<() => Promise<unknown>> = [];

function reloadForDevMismatch(): boolean {
  if (devReloadScheduled || typeof window === 'undefined') return devReloadScheduled;
  try {
    const lastReload = Number(sessionStorage.getItem('dev_sync_reload_ts') || '0');
    if (Date.now() - lastReload < 3000) return false;
    sessionStorage.setItem('dev_sync_reload_ts', String(Date.now()));
  } catch {
    // Ignore sessionStorage restrictions
  }
  devReloadScheduled = true;
  window.location.reload();
  return true;
}

async function checkDevBundleSync(): Promise<boolean> {
  if (!import.meta.env.DEV || typeof window === 'undefined') return true;
  if (devReloadScheduled) return false;

  const win = window as Window & {
    __DEV_BOOT_ID__?: string;
    __DEV_DEPS_HASH__?: string | null;
  };
  const initialBootId = win.__DEV_BOOT_ID__;

  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) return true;
    const data = (await res.json()) as { devBootId?: string; devDepsHash?: string | null };

    if (!initialBootId || (data.devBootId && data.devBootId !== initialBootId)) {
      return !reloadForDevMismatch();
    }

    if (data.devDepsHash) {
      if (!win.__DEV_DEPS_HASH__) {
        win.__DEV_DEPS_HASH__ = data.devDepsHash;
      } else if (data.devDepsHash !== win.__DEV_DEPS_HASH__) {
        return !reloadForDevMismatch();
      }
    }
  } catch {
    // Offline or unreachable — proceed with normal module import
  }

  return true;
}

function safeLazy<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  if (!import.meta.env.DEV) {
    return lazy(async () => {
      try {
        return await importer();
      } catch (error) {
        if (isChunkLoadErrorMessage(error) && typeof navigator !== 'undefined' && navigator.onLine) {
          const reloaded = await recoverFromChunkError();
          if (reloaded) {
            return new Promise<{ default: T }>(() => {});
          }
        }
        throw error;
      }
    });
  }
  devImporters.push(importer);
  return lazy(async () => {
    const inSync = await checkDevBundleSync();
    if (!inSync) {
      return new Promise<{ default: T }>(() => {});
    }
    return importer();
  });
}

// Lazy load pages for better performance
const Home = safeLazy(() => import('./pages/Home'));
const Surahs = safeLazy(() => import('./pages/Surahs'));
const SurahDetails = safeLazy(() => import('./pages/SurahDetails'));
const Stories = safeLazy(() => import('./pages/Stories'));
const StoryDetails = safeLazy(() => import('./pages/StoryDetails'));
const Rulings = safeLazy(() => import('./pages/Rulings'));
const Search = safeLazy(() => import('./pages/Search'));
const QuranWird = safeLazy(() => import('./pages/QuranWird'));
const Library = safeLazy(() => import('./pages/Library'));
const StaticTafsirs = safeLazy(() => import('./pages/StaticTafsirs'));
const ProphetMuhammad = safeLazy(() => import('./pages/ProphetMuhammad'));
const Azkar = safeLazy(() => import('./pages/Azkar'));
const BestDhikr = safeLazy(() => import('./pages/BestDhikr'));
const Bookmarks = safeLazy(() => import('./pages/Bookmarks'));
const VerseSearch = safeLazy(() => import('./pages/VerseSearch'));
const Ruqyah = safeLazy(() => import('./pages/Ruqyah'));
const Hadith = safeLazy(() => import('./pages/Hadith'));
const HeartMessagePage = safeLazy(() => import('./pages/HeartMessagePage'));

const PageTransition = ({ children, location }: { children: React.ReactNode; location: any }) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

function RouteErrorBoundary({ children, resetKey }: { children: React.ReactNode; resetKey: string }) {
  return <RouteErrorBoundaryInner resetKey={resetKey}>{children}</RouteErrorBoundaryInner>;
}

class RouteErrorBoundaryInner extends React.Component<
  { children: React.ReactNode; resetKey: string },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; resetKey: string }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadErrorMessage(error) && typeof window !== 'undefined' && navigator.onLine) {
      void recoverFromChunkError();
    }
  }

  render() {
    if (this.state.hasError) {
      const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;
      return (
        <div className="flex flex-col items-center justify-center min-h-[70vh] px-6 text-center gap-4">
          <p className="text-base font-bold text-slate-700 dark:text-slate-200">
            {isOffline
              ? 'تعذر فتح هذه الصفحة حالياً لعدم توفر اتصال بالإنترنت'
              : 'جارٍ تحديث بيانات الصفحة، يرجى إعادة المحاولة'}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-bold"
            >
              إعادة المحاولة
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.assign('/');
              }}
              className="px-5 py-2.5 rounded-xl bg-black/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-sm font-bold"
            >
              الرئيسية
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppContent() {
  const { theme, uiFontSize, keepScreenAwake, resetModalCount } = useStore();
  const isAudioPlaying = useAudioStore((state) => state.isPlaying);
  const [isDark, setIsDark] = useState(false);
  const location = useLocation();

  useWakeLock(keepScreenAwake && (isReadingRoute(location.pathname) || isAudioPlaying));

  React.useEffect(() => {
    const root = window.document.documentElement;

    const applyThemeLogic = async () => {
      let isDarkTheme = false;
      if (theme === 'auto') {
        isDarkTheme = window.matchMedia('(prefers-color-scheme: dark)').matches;
      } else {
        isDarkTheme = theme === 'dark';
      }

      if (isDarkTheme) {
        root.classList.add('dark');
        root.style.colorScheme = 'dark';
        root.style.backgroundColor = '#0f172a';
      } else {
        root.classList.remove('dark');
        root.style.colorScheme = 'light';
        root.style.backgroundColor = '#FDFBF7';
      }

      const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
      if (colorSchemeMeta) {
        colorSchemeMeta.setAttribute('content', isDarkTheme ? 'dark' : 'light');
      }

      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) {
        themeMeta.setAttribute('content', isDarkTheme ? '#0f172a' : '#FDFBF7');
      }

      const appleStatusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (appleStatusMeta) {
        appleStatusMeta.setAttribute('content', isDarkTheme ? 'black-translucent' : 'default');
      }

      setIsDark(isDarkTheme);
      localStorage.setItem('theme-mode', theme);
    };

    // Initial apply
    applyThemeLogic();
    root.style.fontSize = `${uiFontSize}px`;

    // System Theme Change Listener & Tab Resume Listener
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (theme === 'auto') {
        applyThemeLogic();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && theme === 'auto') {
        applyThemeLogic();
      }
    };

    mediaQuery.addEventListener('change', handleMediaChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mediaQuery.removeEventListener('change', handleMediaChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [theme, uiFontSize]);

  React.useEffect(() => {
    resetModalCount();
  }, [resetModalCount]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnlineSync = () => {
      if (navigator.onLine) {
        void syncOfflineAssets({ reason: 'online' });
      }
    };

    const handleVisibilitySync = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncOfflineAssets({ reason: 'online' });
      }
    };

    if (navigator.onLine) {
      void syncOfflineAssets({ reason: 'startup' });
    }

    window.addEventListener('online', handleOnlineSync);
    document.addEventListener('visibilitychange', handleVisibilitySync);
    navigator.serviceWorker?.addEventListener('controllerchange', handleOnlineSync);

    return () => {
      window.removeEventListener('online', handleOnlineSync);
      document.removeEventListener('visibilitychange', handleVisibilitySync);
      navigator.serviceWorker?.removeEventListener('controllerchange', handleOnlineSync);
    };
  }, []);

  React.useEffect(() => {
    if (import.meta.env.DEV) return;
    if (typeof window === 'undefined' || !navigator.onLine) return;

    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        import('./pages/Azkar'),
        import('./pages/BestDhikr'),
        import('./pages/Library'),
        import('./pages/QuranWird'),
        import('./pages/Bookmarks'),
        import('./pages/Surahs'),
      ]);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (!import.meta.env.DEV) return;

    let cancelled = false;
    const warmUp = async () => {
      const inSync = await checkDevBundleSync();
      if (!inSync || cancelled) return;
      await Promise.allSettled(devImporters.map((load) => load()));
    };
    void warmUp();

    const handleSyncCheck = () => {
      if (document.visibilityState === 'visible') {
        void checkDevBundleSync();
      }
    };
    const handleFocus = () => {
      void checkDevBundleSync();
    };

    document.addEventListener('visibilitychange', handleSyncCheck);
    window.addEventListener('focus', handleFocus);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleSyncCheck);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return (
    <div className="min-h-screen w-full max-w-full bg-[#FDFBF7] dark:bg-dark-bg transition-colors duration-500 relative overflow-x-clip">
      {/* Top safe area background (to ensure area above headers is solid) */}
      <div
        className="fixed top-0 left-0 right-0 h-[calc(2.25rem+env(safe-area-inset-top))] z-[48] pointer-events-none transition-colors duration-500"
        style={{ backgroundColor: isDark ? '#0f172a' : '#FDFBF7' }}
      />

      {/* Background atmospheric glow for dark mode */}
      <div className="fixed inset-0 pointer-events-none opacity-0 dark:opacity-100 transition-opacity duration-1000 atmosphere-gradient" />

      <RouteErrorBoundary resetKey={location.pathname}>
        <Suspense fallback={
          <div className="flex items-center justify-center h-screen">
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        }>
          <PageTransition location={location}>
            <Routes location={location}>
              <Route path="/" element={<Home />} />
              <Route path="/surahs" element={<Surahs />} />
              <Route path="/surahs/:id" element={<SurahDetails />} />
              <Route path="/juz/30" element={<Navigate to="/surahs/78?juz=30" replace />} />
              <Route path="/stories" element={<Stories />} />
              <Route path="/stories/:id" element={<StoryDetails />} />
              <Route path="/rulings" element={<Rulings />} />
              <Route path="/search" element={<Search />} />
              <Route path="/wird" element={<QuranWird />} />
              <Route path="/library" element={<Library />} />
              <Route path="/library/static-tafsirs" element={<StaticTafsirs />} />
              <Route path="/library/prophet-muhammad" element={<ProphetMuhammad />} />
              <Route path="/library/azkar/:category" element={<Azkar />} />
              <Route path="/library/best-dhikr" element={<BestDhikr />} />
              <Route path="/library/ruqyah" element={<Ruqyah />} />
              <Route path="/bookmarks" element={<Bookmarks />} />
              <Route path="/verse-search" element={<VerseSearch />} />
              <Route path="/library/hadith" element={<Hadith />} />
              <Route path="/heart-message" element={<HeartMessagePage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </PageTransition>
        </Suspense>
      </RouteErrorBoundary>
      <BottomOverlayStack>
        <OfflineIndicator />
        <UpdateBanner />
        <PWAInstallButton variant="floating" />
      </BottomOverlayStack>
      <ScrollToTopButton />
      <QuranAudioPlayer />
      <ReciterPickerModal />
      <AudioOptionsModal />
      <SurahDownloadModal />
      <DownloadsManagerModal />
      <BottomNav />

      {/* Bottom safe area background (to ensure area below nav is solid) */}
      <div
        className="fixed bottom-0 left-0 right-0 h-[calc(1.25rem+env(safe-area-inset-bottom))] z-[48] pointer-events-none transition-colors duration-500"
        style={{ backgroundColor: isDark ? '#0f172a' : '#FDFBF7' }}
      />
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <HistoryGuard />
      <AppContent />
    </Router>
  );
}
