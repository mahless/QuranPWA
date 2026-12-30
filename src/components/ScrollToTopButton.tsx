import React, { useEffect, useState, useCallback } from 'react';
import { ArrowUp } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { useAudioStore } from '../store/useAudioStore';
import { useReadingDockStore } from '../store/useReadingDockStore';
import { SCROLL_TO_TOP_EVENT, shouldShowScrollToTop } from '../utils/scrollTopUtils';

export default function ScrollToTopButton() {
  const { pathname, search } = useLocation();
  const modalCount = useStore((state) => state.modalCount);
  const isAudioOpen = useAudioStore((state) => state.isOpen);
  const isAudioCollapsed = useAudioStore((state) => state.isPlayerCollapsed);
  const hasControls = useReadingDockStore((state) => state.controls !== null);
  const [isVisible, setIsVisible] = useState(false);

  const evaluateVisibility = useCallback(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const nextVisible = shouldShowScrollToTop({
      scrollY: window.scrollY,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      modalCount,
    });
    setIsVisible((prev) => (prev === nextVisible ? prev : nextVisible));
  }, [modalCount]);

  useEffect(() => {
    evaluateVisibility();

    let rafId: number | null = null;
    const scheduleEvaluate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        evaluateVisibility();
      });
    };

    window.addEventListener('scroll', scheduleEvaluate, { passive: true });
    window.addEventListener('resize', scheduleEvaluate, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && document.body) {
      resizeObserver = new ResizeObserver(scheduleEvaluate);
      resizeObserver.observe(document.body);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleEvaluate);
      window.removeEventListener('resize', scheduleEvaluate);
      resizeObserver?.disconnect();
    };
  }, [evaluateVisibility, pathname, search]);

  const handleClick = () => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(SCROLL_TO_TOP_EVENT));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.button
          type="button"
          onClick={handleClick}
          aria-label="العودة إلى أعلى الصفحة"
          title="العودة إلى أعلى الصفحة"
          data-testid="scroll-to-top-button"
          initial={{ opacity: 0, scale: 0.85, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.85, y: 8 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          className={`fixed left-4 ${
            isAudioOpen
              ? isAudioCollapsed
                ? 'bottom-[calc(9.6rem+env(safe-area-inset-bottom))]'
                : 'bottom-[calc(10.85rem+env(safe-area-inset-bottom))]'
              : hasControls
                ? 'bottom-[calc(9.6rem+env(safe-area-inset-bottom))]'
                : 'bottom-[calc(5.85rem+env(safe-area-inset-bottom))]'
          } z-[56] w-11 h-11 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-primary/65 dark:border-emerald-400/75 text-primary dark:text-emerald-400 shadow-lg shadow-black/10 dark:shadow-black/35 flex items-center justify-center active:scale-90 hover:bg-primary/5 dark:hover:bg-emerald-500/10 transition-all cursor-pointer`}
        >
          <ArrowUp size={20} strokeWidth={2.4} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
