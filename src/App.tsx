import React, { Suspense, lazy, useState } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import BottomNav from './components/BottomNav';
import ScrollToTop from './components/ScrollToTop';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useStore } from './store/useStore';

// Lazy load pages for better performance
const Home = lazy(() => import('./pages/Home'));
const Surahs = lazy(() => import('./pages/Surahs'));
const SurahDetails = lazy(() => import('./pages/SurahDetails'));
const Stories = lazy(() => import('./pages/Stories'));
const StoryDetails = lazy(() => import('./pages/StoryDetails'));
const Rulings = lazy(() => import('./pages/Rulings'));
const Search = lazy(() => import('./pages/Search'));
const QuranWird = lazy(() => import('./pages/QuranWird'));
const Library = lazy(() => import('./pages/Library'));
const StaticTafsirs = lazy(() => import('./pages/StaticTafsirs'));
const ProphetMuhammad = lazy(() => import('./pages/ProphetMuhammad'));
const Azkar = lazy(() => import('./pages/Azkar'));
const BestDhikr = lazy(() => import('./pages/BestDhikr'));
const Bookmarks = lazy(() => import('./pages/Bookmarks'));
const VerseSearch = lazy(() => import('./pages/VerseSearch'));
const Ruqyah = lazy(() => import('./pages/Ruqyah'));
const Hadith = React.lazy(() => import('./pages/Hadith'));
const HeartMessagePage = lazy(() => import('./pages/HeartMessagePage'));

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

import { notificationService } from './services/NotificationService';

function AppContent() {
  const { theme, uiFontSize, resetModalCount } = useStore();
  const [isDark, setIsDark] = useState(false);
  const location = useLocation();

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
    void notificationService.init();
  }, [resetModalCount]);

  return (
    <div className="min-h-screen bg-[#FDFBF7] dark:bg-dark-bg transition-colors duration-500 relative overflow-hidden">
      {/* Top safe area background (to ensure area above headers is solid) */}
      <div
        className="fixed top-0 left-0 right-0 h-[calc(2.25rem+env(safe-area-inset-top))] z-[48] pointer-events-none transition-colors duration-500"
        style={{ backgroundColor: isDark ? '#0f172a' : '#FDFBF7' }}
      />

      {/* Background atmospheric glow for dark mode */}
      <div className="fixed inset-0 pointer-events-none opacity-0 dark:opacity-100 transition-opacity duration-1000 atmosphere-gradient" />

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
      <OfflineIndicator />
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
      <AppContent />
    </Router>
  );
}
