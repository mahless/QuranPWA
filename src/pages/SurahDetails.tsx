import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useParams, useNavigate, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Type, Eye, Bookmark, BookmarkCheck, Search, X, CheckCircle2, ScrollText, BookOpen, RefreshCw } from 'lucide-react';
import confetti from 'canvas-confetti';
import surahsData from '../data/surahs.json';
import storiesData from '../data/stories.json';
import juzMapping from '../data/juz_mapping.json';
import { Surah } from '../types/quran';

interface VerseWithSurah {
  number: number;
  text: string;
  surahId: number;
}
import { useStore } from '../store/useStore';
import { arabicIncludes } from '../utils/arabicUtils';
import AyahNumber from '../components/AyahNumber';
import { FormattedQuranText } from '../components/FormattedQuranText';
import { KaabaIcon, MedinaIcon } from '../assets/SurahIcons';
import { useWirdStore } from '../store/useWirdStore';
import { formatPeaceBeUponHim } from '../utils/textFormatters';
import VerseExplanationModal from '../components/VerseExplanationModal';
import { resolveVerseSurahName, formatJuzLabel, isAyahInVerseRanges } from '../utils/arabicUtils';
import {
  isJuz30FullPage,
  resolveSurahRange,
  resolveJuzForVerse,
  resolveActiveVerseFromAnchors,
  shouldShowInlineJuzBanner,
  JUZ_30_NUMBER,
  JUZ_30_START_SURAH,
  VerseScrollAnchor,
} from '../utils/quranRangeUtils';
import { getGlobalVerseIndex, getNextWirdRange, getWirdPortionOption, TOTAL_VERSES } from '../utils/wirdUtils';
import { SCROLL_TO_TOP_EVENT } from '../utils/scrollTopUtils';
import { OfflineHeaderButton } from '../components/OfflineHeaderButton';
import { computeFollowAyahScrollY } from '../utils/floatingLayoutUtils';
import { useAudioStore } from '../store/useAudioStore';
import { useReadingDockStore } from '../store/useReadingDockStore';
import { quranAudioController } from '../services/quranAudioController';
import { PlaybackRange } from '../utils/quranAudioUtils';

export default function SurahDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { fontSize, setFontSize, setLastReadSurah, addBookmark, removeBookmark, bookmarks } = useStore();
  
  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const juzParam = queryParams.get('juz');
  const startAyahParam = queryParams.get('startAyah');
  const endSurahParam = queryParams.get('endSurah');
  const endAyahParam = queryParams.get('endAyah');
  const verseRange = queryParams.get('verses');
  const targetVerse = queryParams.get('v');
  const isWird = queryParams.get('wird') === 'true';
  const { settings: wirdSettings, markAsRead } = useWirdStore();
  const isMarkingWirdRef = useRef(false);

  const audioIsOpen = useAudioStore((state) => state.isOpen);
  const audioIsPlaying = useAudioStore((state) => state.isPlaying);
  const audioSurahId = useAudioStore((state) => state.currentSurahId);
  const audioAyah = useAudioStore((state) => state.currentAyah);
  const followRecitation = useAudioStore((state) => state.followRecitation);
  const lastAutoScrolledAyahKeyRef = useRef<string | null>(null);
  const surahHeaderNavRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    isMarkingWirdRef.current = false;
  }, [id, location.search]);

  const [selectedTafsirVerse, setSelectedTafsirVerse] = useState<VerseWithSurah | null>(null);
  const [tafsirData, setTafsirData] = useState<Record<string, string[]>>({});
  const [wordMeaningsData, setWordMeaningsData] = useState<Record<string, {w: string, m: string}[]>>({});
  const [extraDataError, setExtraDataError] = useState(false);
  const [extraReloadTick, setExtraReloadTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setExtraDataError(false);

    // Load Tafsir
    import('../data/tafsir_muyassar.json')
      .then((data) => {
        if (!cancelled) setTafsirData(data.default || data);
      })
      .catch(() => {
        if (!cancelled) setExtraDataError(true);
      });
    
    // Load Word Meanings
    import('../data/word_meanings_seraj.json')
      .then((data) => {
        if (!cancelled) setWordMeaningsData(data.default || data);
      })
      .catch(() => {
        if (!cancelled) setExtraDataError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [extraReloadTick]);

  const [wasAutoScrolling, setWasAutoScrolling] = useState(false);

  const handleVerseClick = (verse: VerseWithSurah) => {
    if (isAutoScrolling) {
      setWasAutoScrolling(true);
      setIsAutoScrolling(false);
    } else {
      setWasAutoScrolling(false);
    }
    setSelectedTafsirVerse(verse);
  };

  const [verses, setVerses] = useState<VerseWithSurah[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const lastScrollYRef = useRef(0);
  const isProgrammaticScrollRef = useRef(false);
  const programmaticScrollTimeoutRef = useRef<number | null>(null);
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [hasInitialScrolled, setHasInitialScrolled] = useState(false);
  const hasInitialScrolledRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeVerse, setActiveVerse] = useState<{surahId: number, number: number} | null>(null);
  const activeVerseRef = useRef<{surahId: number, number: number} | null>(null);
  activeVerseRef.current = activeVerse;
  
  const surahMetadata = (surahsData as any[]).find(s => 
    s.number === Number(id) || s.name === id
  );

  const isJuz30Page = useMemo(
    () => isJuz30FullPage(surahMetadata?.number, juzParam, endSurahParam, isWird),
    [surahMetadata?.number, juzParam, endSurahParam, isWird]
  );

  const headerSurahMetadata = activeVerse 
    ? (surahsData as any[]).find(s => s.number === activeVerse.surahId) || surahMetadata
    : surahMetadata;

  const parsedTargetVerse = useMemo(() => {
    const n = targetVerse ? parseInt(targetVerse, 10) : NaN;
    return Number.isFinite(n) && n >= 1 ? n : null;
  }, [targetVerse]);

  const parsedStartAyah = useMemo(() => {
    const n = startAyahParam ? parseInt(startAyahParam, 10) : NaN;
    return Number.isFinite(n) && n >= 1 ? n : null;
  }, [startAyahParam]);

  const activePlaybackRange: PlaybackRange | null = useMemo(() => {
    if (isWird && startAyahParam && endSurahParam && endAyahParam && surahMetadata) {
      const sAyah = parseInt(startAyahParam, 10);
      const eSurah = parseInt(endSurahParam, 10);
      const eAyah = parseInt(endAyahParam, 10);
      if (Number.isFinite(sAyah) && Number.isFinite(eSurah) && Number.isFinite(eAyah)) {
        return {
          startSurah: surahMetadata.number,
          startAyah: Math.max(1, sAyah),
          endSurah: eSurah,
          endAyah: Math.max(1, eAyah),
          label: 'الورد اليومي',
        };
      }
    }
    if (isJuz30Page) {
      return {
        startSurah: 78,
        startAyah: 1,
        endSurah: 114,
        endAyah: 6,
        label: 'الجزء الثلاثون',
      };
    }
    return null;
  }, [isWird, startAyahParam, endSurahParam, endAyahParam, surahMetadata, isJuz30Page]);

  // Auto Scroll States
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState<5 | 10 | 15 | 20>(5); // pixels per second

  const speedLabels: Record<number, string> = {
    5: 'بطيء',
    10: 'متوسط',
    15: 'سريع',
    20: 'سريع جداً'
  };

  const cycleSpeed = () => {
    setScrollSpeed(prev => {
      if (prev === 5) return 10;
      if (prev === 10) return 15;
      if (prev === 15) return 20;
      return 5;
    });
  };

  useEffect(() => {
    hasInitialScrolledRef.current = false;
    setHasInitialScrolled(false);
    setActiveVerse(null);
    setIsAutoScrolling(false);
    setIsHeaderVisible(true);
    lastScrollYRef.current = 0;
    window.scrollTo(0, 0);
  }, [id, location.search]);

  // Pause free auto-scroll when audio recitation is actively following ayahs
  useEffect(() => {
    if (audioIsPlaying && followRecitation && isAutoScrolling) {
      setIsAutoScrolling(false);
    }
  }, [audioIsPlaying, followRecitation, isAutoScrolling]);

  // Smoothly scroll the active recited ayah into view
  useEffect(() => {
    if (!audioIsOpen || !audioIsPlaying || !followRecitation) return;
    if (audioSurahId === null || audioAyah === null || audioAyah < 1) return;
    const key = `${audioSurahId}:${audioAyah}`;
    if (lastAutoScrolledAyahKeyRef.current === key) return;

    const el = document.getElementById(`verse-s${audioSurahId}-v${audioAyah}`);
    if (!el) return;

    lastAutoScrolledAyahKeyRef.current = key;
    const rect = el.getBoundingClientRect();
    const headerBottom = isHeaderVisible
      ? surahHeaderNavRef.current?.getBoundingClientRect().bottom ?? null
      : null;

    const targetScrollY = computeFollowAyahScrollY({
      currentScrollY: window.scrollY,
      elementTop: rect.top,
      viewportHeight: window.innerHeight,
      scrollHeight: document.documentElement.scrollHeight,
      headerBottom,
    });
    if (targetScrollY === null) return;

    isProgrammaticScrollRef.current = true;
    window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
    if (programmaticScrollTimeoutRef.current !== null) {
      window.clearTimeout(programmaticScrollTimeoutRef.current);
    }
    programmaticScrollTimeoutRef.current = window.setTimeout(() => {
      isProgrammaticScrollRef.current = false;
      lastScrollYRef.current = window.scrollY;
    }, 700);
  }, [audioIsOpen, audioIsPlaying, followRecitation, audioSurahId, audioAyah, isHeaderVisible]);

  const handleToggleSurahAudio = () => {
    if (!surahMetadata) return;
    const isCurrentSurahLoaded = audioIsOpen && audioSurahId === surahMetadata.number;
    if (isCurrentSurahLoaded) {
      void quranAudioController.togglePlay();
      return;
    }
    const startAyah =
      activePlaybackRange && activePlaybackRange.startSurah === surahMetadata.number
        ? activePlaybackRange.startAyah
        : 1;
    setIsAutoScrolling(false);
    void quranAudioController.playSurah(surahMetadata.number, {
      startAyah,
      range: activePlaybackRange,
      autoPlay: true,
    });
  };

  const handleToggleAutoScroll = () => {
    const next = !isAutoScrolling;
    if (next && audioIsPlaying) {
      useAudioStore.getState().setFollowRecitation(false);
    }
    setIsAutoScrolling(next);
  };

  const toggleAutoScrollRef = useRef(handleToggleAutoScroll);
  toggleAutoScrollRef.current = handleToggleAutoScroll;
  const cycleSpeedRef = useRef(cycleSpeed);
  cycleSpeedRef.current = cycleSpeed;
  const toggleSurahAudioRef = useRef(handleToggleSurahAudio);
  toggleSurahAudioRef.current = handleToggleSurahAudio;

  // Dock reading controls seamlessly with QuranAudioPlayer
  useEffect(() => {
    const { setControls, clearControls } = useReadingDockStore.getState();
    if (isFocusMode || !surahMetadata) {
      clearControls();
      return;
    }
    setControls({
      isAutoScrolling,
      scrollSpeed,
      speedLabel: speedLabels[scrollSpeed],
      onToggleAutoScroll: () => toggleAutoScrollRef.current(),
      onCycleSpeed: () => cycleSpeedRef.current(),
      onToggleAudio: () => toggleSurahAudioRef.current(),
    });
  }, [isFocusMode, isAutoScrolling, scrollSpeed, surahMetadata?.number]);

  useEffect(() => {
    return () => {
      useReadingDockStore.getState().clearControls();
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (isProgrammaticScrollRef.current) {
        lastScrollYRef.current = currentScrollY;
        setIsHeaderVisible(true);
        return;
      }

      if (currentScrollY > lastScrollYRef.current && currentScrollY > 100) {
        setIsHeaderVisible(false);
      } else {
        setIsHeaderVisible(true);
      }
      lastScrollYRef.current = currentScrollY;
    };

    const handleGlobalScrollToTop = () => {
      setIsAutoScrolling(false);
      isProgrammaticScrollRef.current = true;
      setIsHeaderVisible(true);
      if (programmaticScrollTimeoutRef.current !== null) {
        window.clearTimeout(programmaticScrollTimeoutRef.current);
      }
      programmaticScrollTimeoutRef.current = window.setTimeout(() => {
        isProgrammaticScrollRef.current = false;
        lastScrollYRef.current = window.scrollY;
      }, 900);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener(SCROLL_TO_TOP_EVENT, handleGlobalScrollToTop);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener(SCROLL_TO_TOP_EVENT, handleGlobalScrollToTop);
      if (programmaticScrollTimeoutRef.current !== null) {
        window.clearTimeout(programmaticScrollTimeoutRef.current);
      }
    };
  }, []);

  // Track active verse for dynamic Surah / Juz update
  useEffect(() => {
    let rafId: number | null = null;

    const updateActiveVerseFromLayout = () => {
      rafId = null;
      if (isProgrammaticScrollRef.current) return;
      if (parsedTargetVerse && !hasInitialScrolledRef.current) return;

      const root = containerRef.current;
      if (!root) return;

      const verseElements = root.querySelectorAll<HTMLElement>('[id^="verse-"]');
      if (verseElements.length === 0) return;

      const anchors: VerseScrollAnchor[] = [];
      for (let i = 0; i < verseElements.length; i++) {
        const el = verseElements[i];
        const match = /^verse-s(\d+)-v(\d+)$/.exec(el.id);
        if (!match) continue;
        const rect = el.getBoundingClientRect();
        anchors.push({
          surahId: parseInt(match[1], 10),
          number: parseInt(match[2], 10),
          top: rect.top,
          bottom: rect.bottom,
        });
      }

      const anchorY = window.innerHeight * 0.45;
      const nextActive = resolveActiveVerseFromAnchors(anchors, anchorY, window.scrollY);
      if (!nextActive) return;

      const prevActive = activeVerseRef.current;
      if (!prevActive || prevActive.surahId !== nextActive.surahId || prevActive.number !== nextActive.number) {
        setActiveVerse(nextActive);
      }
    };

    const handleScrollForJuz = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateActiveVerseFromLayout);
    };

    window.addEventListener('scroll', handleScrollForJuz, { passive: true });
    window.addEventListener('resize', handleScrollForJuz, { passive: true });
    handleScrollForJuz();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScrollForJuz);
      window.removeEventListener('resize', handleScrollForJuz);
    };
  }, [verses, loading, isFocusMode, startAyahParam, endSurahParam, endAyahParam, localSearchQuery, parsedTargetVerse]);

  // Auto Scroll Logic
  useEffect(() => {
    let requestRef: number;
    let lastTime = 0;
    let exactScrollY = typeof window !== 'undefined' ? window.scrollY : 0;
    let isInteracting = false;

    const handleInteractionStart = () => { isInteracting = true; };
    const handleInteractionEnd = () => { 
      isInteracting = false; 
      exactScrollY = window.scrollY; // Re-sync when interaction ends
    };

    window.addEventListener('touchstart', handleInteractionStart, { passive: true });
    window.addEventListener('touchend', handleInteractionEnd, { passive: true });
    window.addEventListener('wheel', handleInteractionStart, { passive: true });
    
    // Simple way to detect wheel end
    let wheelTimeout: NodeJS.Timeout;
    const handleWheel = () => {
      handleInteractionStart();
      clearTimeout(wheelTimeout);
      wheelTimeout = setTimeout(handleInteractionEnd, 150);
    };
    window.addEventListener('wheel', handleWheel, { passive: true });

    const scroll = (time: number) => {
      if (!isAutoScrolling) return;
      
      if (lastTime !== 0) {
        const deltaTime = time - lastTime;
        
        if (isInteracting) {
          // While user is interacting, just stay synced with their movement
          exactScrollY = window.scrollY;
        } else {
          // deltaTime is typically ~16.6ms for 60fps
          // scrollSpeed is pixels per second
          const nextY = exactScrollY + (scrollSpeed * deltaTime) / 1000;
          
          // Check if we've reached the bottom
          const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
          if (nextY >= maxScroll - 2) { // 2px buffer to ensure it stops reliably
            window.scrollTo(window.scrollX, maxScroll);
            setIsAutoScrolling(false);
            return;
          }

          exactScrollY = nextY;
          
          // Exact fractional scrolling provides smooth sub-pixel rendering in modern browsers
          window.scrollTo(window.scrollX, exactScrollY);
          
          // Fallback sync if anything else moves the scroll
          if (Math.abs(window.scrollY - exactScrollY) > 10) {
            exactScrollY = window.scrollY;
          }
        }
      }
      
      lastTime = time;
      requestRef = requestAnimationFrame(scroll);
    };

    if (isAutoScrolling) {
      lastTime = performance.now();
      exactScrollY = window.scrollY;
      requestRef = requestAnimationFrame(scroll);
    }

    return () => {
      if (requestRef) cancelAnimationFrame(requestRef);
      window.removeEventListener('touchstart', handleInteractionStart);
      window.removeEventListener('touchend', handleInteractionEnd);
      window.removeEventListener('wheel', handleInteractionStart);
      window.removeEventListener('wheel', handleWheel);
      clearTimeout(wheelTimeout);
    };
  }, [isAutoScrolling, scrollSpeed]);

  const nextSurah = (surahsData as any[]).find(s => s.number === (surahMetadata?.number || 0) + 1);
  const prevSurah = (surahsData as any[]).find(s => s.number === (surahMetadata?.number || 0) - 1);
  const rawRelatedStories = (storiesData as any[]).filter(story => 
    story.references.some((ref: any) => {
      if (typeof ref.surah === 'number') return ref.surah === Number(id);
      return ref.surah === surahMetadata?.name;
    })
  );
  
  const relatedStories = useMemo(() => {
    return rawRelatedStories
      .filter((story, index, self) => 
        index === self.findIndex((t) => t.title === story.title)
      )
      .sort((a, b) => a.title.length - b.title.length);
  }, [rawRelatedStories]);

  const isBookmarked = useMemo(() => 
    bookmarks.some(b => b.surahId === Number(id) && !b.verseNumber && !b.juzNumber),
    [bookmarks, id]
  );

  const toggleBookmark = () => {
    if (isBookmarked) {
      const bookmark = bookmarks.find(b => b.surahId === Number(id) && !b.verseNumber && !b.juzNumber);
      if (bookmark) removeBookmark(bookmark.id);
    } else if (surahMetadata) {
      addBookmark({
        surahId: surahMetadata.number,
        surahName: surahMetadata.name
      });
    }
  };

  const toggleVerseBookmark = (verseNumber: number, targetSurahId: number = Number(id)) => {
    const bookmark = bookmarks.find(b => b.surahId === targetSurahId && b.verseNumber === verseNumber && !b.juzNumber);
    if (bookmark) {
      removeBookmark(bookmark.id);
    } else {
      const targetSurahName = resolveVerseSurahName(surahsData as any[], targetSurahId, surahMetadata?.name || '');
      if (targetSurahName && targetSurahId) {
        addBookmark({
          surahId: targetSurahId,
          surahName: targetSurahName,
          verseNumber
        });
      }
    }
  };

  const isVerseBookmarked = (verseNumber: number, targetSurahId: number = Number(id)) => {
    return bookmarks.some(b => b.surahId === targetSurahId && b.verseNumber === verseNumber && !b.juzNumber);
  };

  const toggleJuzBookmark = (juzNumber: number, verseNumber: number, targetSurahId: number = Number(id)) => {
    const bookmark = bookmarks.find(b => b.juzNumber === juzNumber);
    if (bookmark) {
      removeBookmark(bookmark.id);
    } else {
      const targetSurahName = resolveVerseSurahName(surahsData as any[], targetSurahId, surahMetadata?.name || '');
      if (targetSurahName && targetSurahId) {
        addBookmark({
          surahId: targetSurahId,
          surahName: targetSurahName,
          verseNumber,
          juzNumber
        });
      }
    }
  };

  const isJuzBookmarked = (juzNumber: number) => {
    return bookmarks.some(b => b.juzNumber === juzNumber);
  };

  useEffect(() => {
    if (verseRange) {
      setIsFocusMode(true);
    } else {
      setIsFocusMode(false);
    }
  }, [verseRange]);

  useEffect(() => {
    if (!surahMetadata) return;
    let cancelled = false;
    setLastReadSurah(surahMetadata.number);
    window.scrollTo(0, 0);

    const loadVerses = async () => {
      try {
        setLoading(true);
        setLoadError(null);
        const { startSurah, endSurah } = resolveSurahRange(
          surahMetadata.number,
          endSurahParam,
          isJuz30Page
        );

        const surahIds = Array.from(
          { length: Math.max(0, endSurah - startSurah + 1) },
          (_, i) => startSurah + i
        );

        const loadedChunks = await Promise.all(
          surahIds.map(async (sId) => {
            const response = await import(`../data/quran/surah_${sId}.json`);
            const data = response.default;
            return Object.entries(data.verse)
              .map(([key, text]) => ({
                number: parseInt(key.replace('verse_', ''), 10),
                text: text as string,
                surahId: sId
              }))
              .sort((a, b) => a.number - b.number);
          })
        );

        if (!cancelled) {
          setVerses(loadedChunks.flat());
        }
      } catch {
        if (!cancelled) {
          setLoadError('تعذر تحميل آيات السورة حالياً. يرجى التحقق من الاتصال ثم إعادة المحاولة.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadVerses();
    return () => {
      cancelled = true;
    };
  }, [id, surahMetadata, endSurahParam, isJuz30Page, setLastReadSurah, reloadTick]);

  // Scroll to target verse when loading finished
  useEffect(() => {
    if (!loading && verses.length > 0 && parsedTargetVerse && surahMetadata && !hasInitialScrolled) {
      const jumpTimer = window.setTimeout(() => {
        const element = document.getElementById(`verse-s${surahMetadata.number}-v${parsedTargetVerse}`);
        if (element) {
          isProgrammaticScrollRef.current = true;
          setIsHeaderVisible(true);
          setActiveVerse({ surahId: surahMetadata.number, number: parsedTargetVerse });
          element.scrollIntoView({ behavior: 'auto', block: 'center' });
          // Highlight the verse briefly
          element.classList.add('bg-amber-200/40', 'dark:bg-amber-900/30', 'rounded', 'px-1');
          window.setTimeout(() => {
            element.classList.remove('bg-amber-200/40', 'dark:bg-amber-900/30', 'rounded', 'px-1');
          }, 3000);
          if (programmaticScrollTimeoutRef.current !== null) {
            window.clearTimeout(programmaticScrollTimeoutRef.current);
          }
          programmaticScrollTimeoutRef.current = window.setTimeout(() => {
            isProgrammaticScrollRef.current = false;
            lastScrollYRef.current = window.scrollY;
          }, 300);
          hasInitialScrolledRef.current = true;
          setHasInitialScrolled(true);
        }
      }, 150);
      return () => window.clearTimeout(jumpTimer);
    }
  }, [loading, verses, parsedTargetVerse, hasInitialScrolled, surahMetadata]);

  const displayedVerses = useMemo(() => {
    let filtered = verses as unknown as VerseWithSurah[];
    
    // Support new multi-surah wird range params
    if (startAyahParam && endSurahParam && endAyahParam) {
      const sSurah = parseInt(id!);
      const eSurah = parseInt(endSurahParam);
      const sAyah = parseInt(startAyahParam);
      const eAyah = parseInt(endAyahParam);

      filtered = filtered.filter(v => {
        if (v.surahId === sSurah && v.surahId === eSurah) {
          return v.number >= sAyah && v.number <= eAyah;
        }
        if (v.surahId === sSurah) return v.number >= sAyah;
        if (v.surahId === eSurah) return v.number <= eAyah;
        return v.surahId > sSurah && v.surahId < eSurah;
      });
    } else if (isFocusMode && verseRange) {
      filtered = filtered.filter(v => isAyahInVerseRanges(v.number, verseRange));
    }
    
    if (localSearchQuery.length > 1) {
      filtered = filtered.filter(v => arabicIncludes(v.text, localSearchQuery));
    }
    return filtered;
  }, [verses, isFocusMode, verseRange, startAyahParam, endSurahParam, endAyahParam, id, localSearchQuery]);


  const renderedVerses = useMemo(() => {
    return displayedVerses.filter((v) => {
      if (v.number === 0) return false;
      if (v.surahId === 1 && v.number === 1 && !isFocusMode && !startAyahParam) return false;
      return true;
    });
  }, [displayedVerses, isFocusMode, startAyahParam]);

  const currentJuz = useMemo(() => {
    if (isJuz30Page) return JUZ_30_NUMBER;
    if (!surahMetadata) return null;

    if (activeVerse) {
      return resolveJuzForVerse(activeVerse.surahId, activeVerse.number);
    }

    if (parsedTargetVerse && !hasInitialScrolled) {
      return resolveJuzForVerse(surahMetadata.number, parsedTargetVerse);
    }

    const firstVisibleVerse =
      renderedVerses[0] ||
      displayedVerses.find((v) => v.number >= 1) ||
      verses.find((v) => v.number >= 1);

    if (firstVisibleVerse) {
      return resolveJuzForVerse(firstVisibleVerse.surahId, firstVisibleVerse.number);
    }

    return resolveJuzForVerse(
      surahMetadata.number,
      parsedStartAyah ?? parsedTargetVerse ?? 1
    );
  }, [
    isJuz30Page,
    surahMetadata,
    activeVerse,
    parsedTargetVerse,
    parsedStartAyah,
    hasInitialScrolled,
    renderedVerses,
    displayedVerses,
    verses,
  ]);

  if (!surahMetadata || !headerSurahMetadata) {
    return (
      <div className="pb-20 pt-28 px-4 max-w-2xl mx-auto text-center">
        <p className="text-slate-500 dark:text-slate-400 font-bold mb-4">السورة غير موجودة</p>
        <Link
          to="/surahs"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-primary text-white font-bold text-sm"
        >
          العودة إلى قائمة السور
        </Link>
      </div>
    );
  }

  return (
    <div className={`${audioIsOpen ? (isWird ? 'pb-52' : 'pb-44') : (isWird ? 'pb-32' : 'pb-20')} pt-28 px-2 max-w-2xl mx-auto`}>
      <AnimatePresence>
        {isHeaderVisible && (
          <motion.div 
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed top-[max(1rem,env(safe-area-inset-top))] left-0 right-0 z-50 px-2 py-1.5"
          >
            <nav
              ref={surahHeaderNavRef}
              className="glass rounded-2xl px-2 py-3 flex items-center justify-between gap-2 max-w-2xl mx-auto card-shadow overflow-hidden"
            >
              <div className="flex items-center gap-0 min-w-0 flex-1">
                <button
                  onClick={() => navigate(-1)}
                  className="group relative w-10 h-10 flex items-center justify-center transition-all active:scale-90 shrink-0"
                  title="الرجوع"
                  aria-label="الرجوع"
                >
                  <div className="absolute inset-1 bg-primary/10 dark:bg-emerald-500/10 rounded-full blur-sm opacity-0 group-hover:opacity-100 transition-opacity" />
                  <AyahNumber 
                    number={headerSurahMetadata.number} 
                    size="md"
                    className="!mx-0 !px-0 relative z-10 drop-shadow-sm group-hover:scale-110 transition-transform"
                  />
                </button>
                
                <div className="flex flex-col items-start pr-2 min-w-0 flex-1">
                  <div className="flex items-center gap-1 max-w-full min-w-0">
                    <h1 className="text-xl quran-name text-black dark:text-slate-100 truncate">سورة {headerSurahMetadata.name}</h1>
                    {headerSurahMetadata.revelationType === 'Meccan' ? (
                      <KaabaIcon size={20} className="text-primary dark:text-emerald-400 shrink-0" />
                    ) : (
                      <MedinaIcon size={24} className="text-primary dark:text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <span className="text-[11px] text-black/60 dark:text-slate-400 font-medium flex items-center gap-1 max-w-full truncate">
                    {isWird ? (
                      <>
                        <span>الورد اليومي</span>
                        {currentJuz ? (
                          <span className="text-sm quran-name">({formatJuzLabel(currentJuz)})</span>
                        ) : null}
                      </>
                    ) : isFocusMode ? (
                      `الآيات المحددة (${verseRange})`
                    ) : isJuz30Page ? (
                      <>
                        <span className="text-sm quran-name">{formatJuzLabel(JUZ_30_NUMBER)}</span>
                        <span className="text-[11px] opacity-75">• صفحة متصلة</span>
                      </>
                    ) : (
                      <span className="text-sm quran-name">{formatJuzLabel(currentJuz)}</span>
                    )}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <OfflineHeaderButton />
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-xl p-1 gap-1">
                  <button
                    onClick={() => setIsSearchOpen(!isSearchOpen)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                      isSearchOpen ? 'bg-primary text-white' : 'bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-200'
                    }`}
                    title="بحث في السورة"
                  >
                    <Search size={16} />
                  </button>
                  <button 
                    onClick={() => setFontSize(Math.max(16, fontSize - 2))}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-200 shadow-sm active:bg-slate-50 dark:active:bg-slate-600 active:scale-95 transition-all"
                    title="تصغير الخط"
                  >
                    <span className="text-base font-bold">A-</span>
                  </button>
                  <button 
                    onClick={() => setFontSize(Math.min(48, fontSize + 2))}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-200 shadow-sm active:bg-slate-50 dark:active:bg-slate-600 active:scale-95 transition-all"
                    title="تكبير الخط"
                  >
                    <span className="text-base font-bold">A+</span>
                  </button>
                </div>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <div ref={containerRef} className="will-change-transform">
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="mb-8 mt-4 overflow-hidden px-1 pb-6 pt-2"
          >
            <div className="relative">
              <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                <Search size={20} />
              </div>
              <input
                type="text"
                placeholder={isJuz30Page ? "ابحث في الجزء الثلاثين..." : "ابحث في هذه السورة..."}
                value={localSearchQuery}
                onChange={(e) => setLocalSearchQuery(e.target.value)}
                className="w-full glass py-5 pr-12 pl-12 rounded-3xl card-shadow focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all text-lg dark:text-slate-100 dark:focus:bg-slate-800/80"
                autoFocus
              />
              <AnimatePresence>
                {localSearchQuery.length > 0 && (
                  <motion.button
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    onClick={() => setLocalSearchQuery('')}
                    className="absolute inset-y-0 left-4 flex items-center text-slate-400 active:text-primary dark:text-slate-500 dark:active:text-emerald-400 transition-colors"
                    title="مسح البحث"
                  >
                    <X size={20} />
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
            {localSearchQuery.length > 1 && (
              <p className="text-xs text-slate-400 mt-2 mr-6">
                تم العثور على {displayedVerses.length} آية
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>


      {!loading && !isFocusMode && !isWird && !isJuz30Page && relatedStories.length > 0 && (
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8 px-1"
        >
          <div className="glass p-5 rounded-3xl card-shadow border border-primary/10 dark:border-emerald-500/10 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 dark:bg-emerald-500/10 rounded-bl-[100px] -mr-8 -mt-8" />
            
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-3">
                <div className="p-1.5 bg-primary/10 dark:bg-emerald-500/20 rounded-lg text-primary dark:text-emerald-400">
                  <ScrollText size={18} />
                </div>
                <h3 className="font-bold text-sm uppercase tracking-widest text-slate-700 dark:text-slate-300">قصص مرتبطة بالسورة</h3>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {relatedStories.map((story: any) => (
                  <Link
                    key={story.id}
                    to={`/stories/${story.id}`}
                    className="px-2.5 py-1 bg-white/60 dark:bg-slate-800/60 text-black dark:text-slate-100 rounded-lg text-xs font-semibold border border-slate-200/50 dark:border-slate-700/50 active:bg-primary/5 dark:active:bg-emerald-500/5 active:border-primary/30 dark:active:border-emerald-500/30 transition-all flex items-center gap-1.5 card-shadow-sm"
                  >
                    <span className="truncate">{formatPeaceBeUponHim(story.title)}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="glass px-5 py-10 rounded-3xl card-shadow text-center space-y-4 border border-rose-500/20"
        >
          <p className="text-sm font-bold text-rose-600 dark:text-rose-400 leading-relaxed">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => setReloadTick((prev) => prev + 1)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-primary dark:bg-emerald-500 text-white text-sm font-black active:scale-95 transition-transform"
          >
            <RefreshCw size={16} />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      ) : (
        <div className="min-h-[200px]">
          {extraDataError && (
            <div
              role="status"
              className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs font-bold text-amber-700 dark:text-amber-300"
            >
              <span>تعذر تحميل التفسير أو معاني الكلمات حالياً.</span>
              <button
                type="button"
                onClick={() => setExtraReloadTick((prev) => prev + 1)}
                className="shrink-0 underline font-black active:opacity-70"
              >
                إعادة المحاولة
              </button>
            </div>
          )}
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass px-2 py-8 rounded-3xl card-shadow mb-4 text-center overflow-x-clip"
          >
            <div 
              className="quran-text leading-[1.72] space-x-reverse"
              style={{ 
                fontSize: `${fontSize}px`
              }}
            >
              {/* Early Juz indicator if it starts at the beginning of the Surah */}
              {!isFocusMode && !startAyahParam && (() => {
                const juz = juzMapping.find(j => j.surah === surahMetadata.number && (j.ayah === 1 || j.ayah === 0));
                if (!juz) return null;
                const bookmarked = isJuzBookmarked(juz.juz);
                return (
                  <div className="mb-3">
                    <div className="w-full flex items-center justify-center mb-2">
                      <div className="h-[1px] bg-amber-500/20 flex-grow"></div>
                      <button 
                        onClick={() => toggleJuzBookmark(juz.juz, 1)}
                        className={`mx-2 sm:mx-6 px-3 sm:px-4 py-2 rounded-full border-2 transition-all font-black text-base sm:text-lg tracking-normal flex items-center gap-2 sm:gap-3 max-w-full shrink-0 ${
                          bookmarked 
                            ? 'border-amber-500 bg-amber-500 text-white shadow-md' 
                            : 'border-amber-500/30 bg-amber-50/50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 active:bg-amber-100 dark:active:bg-amber-900/40'
                        }`}
                        title={bookmarked ? "إزالة العلامة المرجعية للجزء" : "حفظ الجزء كعلامة مرجعية"}
                      >
                        <span className="opacity-30 text-base">۞</span>
                        <span className="text-xl tracking-normal quran-name">
                          {formatJuzLabel(juz.juz)}
                        </span>
                        {bookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                        <span className="opacity-30 text-base">۞</span>
                      </button>
                      <div className="h-[1px] bg-amber-500/20 flex-grow"></div>
                    </div>
                    {surahMetadata.number === JUZ_30_START_SURAH && !isJuz30Page && !isWird && (
                      <div className="flex justify-center mt-1 mb-2" style={{ fontFamily: 'var(--font-cairo)' }}>
                        <Link
                          to={`/surahs/${JUZ_30_START_SURAH}?juz=${JUZ_30_NUMBER}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-400 border border-primary/20 dark:border-emerald-500/25 active:scale-95 transition-all"
                        >
                          قراءة الجزء الثلاثون متصلًا (النبأ - الناس)
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Surah 78 header when reading Juz 30 as one continuous page */}
              {isJuz30Page && !isFocusMode && !startAyahParam && localSearchQuery.length <= 1 && (
                <div id={`surah-header-${surahMetadata.number}`} className="w-full my-3 border-t border-primary/10 pt-3">
                  <h2 className="text-2xl quran-name text-primary dark:text-emerald-400 mb-1 text-center">
                    سورة {surahMetadata.name}
                  </h2>
                </div>
              )}

              {/* Initial Basmala */}
              {!isFocusMode && !startAyahParam && surahMetadata.number !== 9 && localSearchQuery.length <= 1 && (
                <div className="mb-1 border-b border-primary/10 pb-2 pt-1 flex justify-center items-center w-full max-w-full overflow-hidden">
                  {surahMetadata.number === 1 ? (
                    <span
                      id="verse-s1-v1"
                      className={`quran-text quran-text-center !text-primary dark:!text-emerald-400 drop-shadow-sm leading-tight px-2 sm:px-4 mx-auto block text-center max-w-full rounded-xl transition-colors duration-300 ${
                        audioIsOpen && audioSurahId === 1 && audioAyah === 1
                          ? 'bg-emerald-500/15 dark:bg-emerald-400/20 ring-1 ring-emerald-500/30 py-1'
                          : ''
                      }`}
                      style={{ fontSize: `min(${fontSize}px, 11vw)`, maxWidth: '100%' }}
                    >
                      <FormattedQuranText text={verses.find(v => v.surahId === 1 && v.number === 1)?.text || ''} />
                      <span className="font-['UthmanicHafs',serif] mx-2 !text-primary dark:!text-emerald-400 opacity-90 relative inline-block drop-shadow-sm align-middle translate-y-[-2px]">{'\u06DD'}١</span>
                    </span>
                  ) : (
                    <span
                      className="quran-text quran-text-center !text-primary dark:!text-emerald-400 drop-shadow-sm px-2 sm:px-4 py-2 mx-auto block text-center max-w-full overflow-hidden"
                      style={{ 
                        fontSize: 'clamp(16px, 6.2vw, 30px)',
                        lineHeight: 'normal',
                        maxWidth: '100%',
                        display: 'inline-block'
                      }}
                    >
                      {'\uFDFD'}
                    </span>
                  )}
                </div>
              )}

              {renderedVerses.length === 0 && localSearchQuery.length > 1 ? (
                <p className="text-base text-slate-400 py-8" style={{ fontFamily: 'var(--font-cairo)' }}>
                  لم يتم العثور على آيات مطابقة لبحثك
                </p>
              ) : (
                renderedVerses.map((verse, idx) => {
                  const prevVerse = idx > 0 ? renderedVerses[idx - 1] : null;
                  const surahChanged = Boolean(prevVerse && prevVerse.surahId !== verse.surahId);
                  const currentSurahMetadata = (surahsData as any[]).find(s => s.number === verse.surahId);
                  const showSurahTransition = Boolean(
                    (surahChanged || (idx === 0 && startAyahParam && verse.surahId !== surahMetadata.number)) && currentSurahMetadata
                  );
                  const showTransitionBasmala = Boolean(
                    showSurahTransition &&
                    currentSurahMetadata &&
                    verse.number === 1 &&
                    currentSurahMetadata.number !== 9 &&
                    currentSurahMetadata.number !== 1 &&
                    localSearchQuery.length <= 1
                  );
                  
                  const rawJuz = juzMapping.find(
                    j => j.surah === verse.surahId && j.ayah === verse.number
                  );
                  const juz = shouldShowInlineJuzBanner({
                    juzEntry: rawJuz,
                    isFocusMode,
                    isFirstRendered: idx === 0,
                    isSurahChanged: surahChanged,
                    hasStartAyahParam: Boolean(startAyahParam),
                  })
                    ? rawJuz
                    : undefined;
                  
                  return (
                    <React.Fragment key={`${verse.surahId}-${verse.number}`}>
                      {showSurahTransition && currentSurahMetadata && (
                        <div id={`surah-header-${currentSurahMetadata.number}`} className="w-full my-5 border-t border-primary/15 pt-4">
                          <h3 className="text-2xl quran-name text-primary dark:text-emerald-400 mb-2 text-center">
                            سورة {currentSurahMetadata.name}
                          </h3>
                          {showTransitionBasmala && (
                            <div className="mb-1 border-b border-primary/10 pb-2 pt-1 flex justify-center items-center w-full max-w-full overflow-hidden">
                              <span
                                className="quran-text quran-text-center !text-primary dark:!text-emerald-400 drop-shadow-sm px-2 sm:px-4 py-2 mx-auto block text-center max-w-full overflow-hidden"
                                style={{ 
                                  fontSize: 'clamp(16px, 6.2vw, 30px)',
                                  lineHeight: 'normal',
                                  maxWidth: '100%',
                                  display: 'inline-block'
                                }}
                              >
                                {'\uFDFD'}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {juz && (() => {
                        const bookmarked = isJuzBookmarked(juz.juz);
                        return (
                          <div className="w-full flex items-center justify-center my-6">
                            <div className="h-[1px] bg-amber-500/20 flex-grow"></div>
                            <button
                              onClick={() => toggleJuzBookmark(juz.juz, verse.number, verse.surahId)}
                              className={`mx-2 sm:mx-6 px-3 sm:px-4 py-2 rounded-full border-2 transition-all flex items-center gap-2 sm:gap-3 font-black text-base sm:text-lg tracking-normal max-w-full shrink-0 ${
                                bookmarked
                                  ? 'border-amber-500 bg-amber-500 text-white shadow-md shadow-amber-500/20'
                                  : 'border-amber-500/30 bg-amber-50/50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 active:bg-amber-100 dark:active:bg-amber-900/40'
                              }`}
                            >
                              <span className="opacity-30 text-base">۞</span>
                              <span className="text-xl tracking-normal quran-name">
                                {formatJuzLabel(juz.juz)}
                              </span>
                              {bookmarked ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                              <span className="opacity-30 text-base">۞</span>
                            </button>
                            <div className="h-[1px] bg-amber-500/20 flex-grow"></div>
                          </div>
                        );
                      })()}
                      <span 
                        id={`verse-s${verse.surahId}-v${verse.number}`}
                        className={`inline transition-colors duration-300 cursor-pointer rounded-md ${
                          audioIsOpen && audioSurahId === verse.surahId && audioAyah === verse.number
                            ? 'bg-emerald-500/15 dark:bg-emerald-400/20 text-emerald-950 dark:text-emerald-50 shadow-[0_0_0_2px_rgba(16,185,129,0.18)] box-decoration-clone'
                            : ''
                        }`}
                        onClick={() => handleVerseClick(verse)}
                      >
                        <FormattedQuranText text={verse.text} />
                      </span>
                      {" "}
                      <button 
                        type="button"
                        onClick={() => toggleVerseBookmark(verse.number, verse.surahId)}
                        className={`inline-flex items-center justify-center align-middle translate-y-[-0.1em] transition-all active:scale-90`}
                        title={isVerseBookmarked(verse.number, verse.surahId) ? "إزالة العلامة المرجعية للآية" : "حفظ الآية كعلامة مرجعية"}
                        aria-label={isVerseBookmarked(verse.number, verse.surahId) ? `إزالة العلامة المرجعية للآية ${verse.number}` : `حفظ الآية ${verse.number} كعلامة مرجعية`}
                      >
                        <AyahNumber 
                          number={verse.number} 
                          isBookmarked={isVerseBookmarked(verse.number, verse.surahId)}
                          size="md"
                        />
                      </button>
                      {" "}
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Surah / Juz End indicator */}
            {!isFocusMode && !startAyahParam && localSearchQuery.length <= 1 && (
              <div className="flex items-center justify-center mt-16 mb-8">
                <div className="h-[1px] bg-primary/20 flex-grow"></div>
                <div className="mx-4 flex flex-col items-center">
                  <AyahNumber 
                    number={isJuz30Page ? JUZ_30_NUMBER : surahMetadata.number} 
                    size="lg"
                  />
                  {isJuz30Page ? (
                    <>
                      <span className="text-base quran-name text-slate-600 dark:text-slate-300 mt-1">نهاية الجزء الثلاثون</span>
                      <span className="text-xs text-slate-400 dark:text-slate-500 mt-0.5" style={{ fontFamily: 'var(--font-cairo)' }}>
                        من سورة النبأ إلى سورة الناس
                      </span>
                    </>
                  ) : (
                    <span className="text-base quran-name text-slate-500 dark:text-slate-400 mt-1">سورة {surahMetadata.name}</span>
                  )}
                </div>
                <div className="h-[1px] bg-primary/20 flex-grow"></div>
              </div>
            )}

            {/* Navigation Buttons */}
            {!isFocusMode && !startAyahParam && (nextSurah || prevSurah) && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="mt-2 mb-2 flex flex-wrap items-center justify-center gap-3"
              >
                {prevSurah && (
                  <Link
                    to={`/surahs/${prevSurah.number}`}
                    className="inline-flex items-center gap-2.5 px-4 py-1.5 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-full font-bold active:scale-95 transition-all group border border-primary/20 dark:border-emerald-500/20"
                  >
                    <ArrowRight className="opacity-70 group-active:translate-x-[4px] transition-transform" size={20} />
                    <span className="text-lg quran-name">سورة {prevSurah.name}</span>
                  </Link>
                )}
                
                {isJuz30Page ? (
                  <Link
                    to="/surahs?tab=juz"
                    className="inline-flex items-center gap-2.5 px-4 py-1.5 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-full font-bold active:scale-95 transition-all group border border-primary/20 dark:border-emerald-500/20"
                  >
                    <span className="text-lg quran-name">قائمة الأجزاء</span>
                    <ArrowRight className="rotate-180 opacity-70 group-active:translate-x-[-4px] transition-transform" size={20} />
                  </Link>
                ) : nextSurah && (
                  <Link
                    to={`/surahs/${nextSurah.number}`}
                    className="inline-flex items-center gap-2.5 px-4 py-1.5 bg-primary/10 dark:bg-emerald-500/10 text-primary dark:text-emerald-400 rounded-full font-bold active:scale-95 transition-all group border border-primary/20 dark:border-emerald-500/20"
                  >
                    <span className="text-lg quran-name">سورة {nextSurah.name}</span>
                    <ArrowRight className="rotate-180 opacity-70 group-active:translate-x-[-4px] transition-transform" size={20} />
                  </Link>
                )}
              </motion.div>
            )}

            {isFocusMode && (
              <button
                onClick={() => setIsFocusMode(false)}
                className="mt-8 text-lg font-bold text-slate-400 active:text-primary transition-colors flex items-center gap-2 mx-auto"
              >
                <Eye size={16} />
                عرض السورة كاملة
              </button>
            )}
          </motion.div>

          {/* Wird Completion Actions - only shown at the end of the Wird page */}
          {isWird && displayedVerses.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="mt-6 mb-2 grid grid-cols-3 gap-2.5 w-full"
            >
              <button
                type="button"
                onClick={() => {
                  if (isMarkingWirdRef.current) return;
                  const lastVerse = displayedVerses[displayedVerses.length - 1];
                  if (lastVerse) {
                    isMarkingWirdRef.current = true;
                    const duration = 3 * 1000;
                    const animationEnd = Date.now() + duration;
                    const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

                    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;

                    const interval: any = setInterval(function() {
                      const timeLeft = animationEnd - Date.now();

                      if (timeLeft <= 0) {
                        return clearInterval(interval);
                      }

                      const particleCount = 50 * (timeLeft / duration);
                      confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
                      confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
                    }, 250);

                    markAsRead({ surah: lastVerse.surahId, ayah: lastVerse.number });

                    setTimeout(() => {
                      navigate('/wird', { replace: true });
                    }, 800);
                  }
                }}
                className="col-span-2 py-4 px-3 glass bg-primary/10 dark:bg-emerald-500/15 text-primary dark:text-emerald-400 rounded-2xl text-base sm:text-lg font-black flex items-center justify-center gap-2 active:scale-[0.98] transition-all border border-primary/25 dark:border-emerald-500/25 shadow-xl shadow-primary/10 dark:shadow-emerald-500/10 min-w-0"
              >
                <CheckCircle2 size={22} className="shrink-0" />
                <span className="truncate">تم قراءة الورد</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isMarkingWirdRef.current) return;
                  const lastVerse = displayedVerses[displayedVerses.length - 1];
                  if (!lastVerse) return;

                  isMarkingWirdRef.current = true;
                  const completedGlobalIndex = getGlobalVerseIndex(lastVerse.surahId, lastVerse.number);
                  markAsRead({ surah: lastVerse.surahId, ayah: lastVerse.number });

                  if (completedGlobalIndex >= TOTAL_VERSES) {
                    navigate('/wird', { replace: true });
                    return;
                  }

                  const activePortion = getWirdPortionOption(wirdSettings.value);
                  const nextWird = getNextWirdRange(
                    { surah: lastVerse.surahId, ayah: lastVerse.number },
                    { ...wirdSettings, mode: 'juz', value: activePortion.value }
                  );

                  navigate(
                    `/surahs/${nextWird.startSurah}?startAyah=${nextWird.startAyah}&endSurah=${nextWird.endSurah}&endAyah=${nextWird.endAyah}&wird=true`,
                    { replace: true }
                  );
                }}
                className="col-span-1 py-3 px-2 glass text-slate-700 dark:text-slate-200 rounded-2xl text-xs sm:text-sm font-black flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 active:scale-[0.98] transition-all border border-black/10 dark:border-white/10 shadow-lg min-w-0 text-center leading-tight"
              >
                <BookOpen size={16} className="text-primary dark:text-emerald-400 shrink-0" />
                <span>قراءة ورد آخر</span>
              </button>
            </motion.div>
          )}
        </div>
      )}
      </div>

      <VerseExplanationModal
        isOpen={!!selectedTafsirVerse}
        onClose={() => {
          setSelectedTafsirVerse(null);
          if (wasAutoScrolling) {
            setIsAutoScrolling(true);
            setWasAutoScrolling(false);
          }
        }}
        verseText={selectedTafsirVerse?.text || ""}
        surahName={resolveVerseSurahName(surahsData as any[], selectedTafsirVerse?.surahId, surahMetadata?.name || '')}
        ayahNumber={selectedTafsirVerse?.number || undefined}
        explanation={
          selectedTafsirVerse 
            ? (tafsirData[selectedTafsirVerse.surahId.toString()]?.[selectedTafsirVerse.number - 1] || 'التفسير غير متوفر في هذه النسخة.')
            : ''
        }
        wordMeanings={
          selectedTafsirVerse
            ? wordMeaningsData[`${selectedTafsirVerse.surahId}:${selectedTafsirVerse.number}`]
            : []
        }
        onPlayFromVerse={
          selectedTafsirVerse
            ? () => {
                const verse = selectedTafsirVerse;
                setSelectedTafsirVerse(null);
                setWasAutoScrolling(false);
                setIsAutoScrolling(false);
                void quranAudioController.playSurah(verse.surahId, {
                  startAyah: verse.number,
                  range: activePlaybackRange,
                  autoPlay: true,
                });
              }
            : undefined
        }
      />
    </div>
  );
}
