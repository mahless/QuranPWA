import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  computeTopicAnchorCompensation,
  computeTopicHeaderTargetScroll,
} from '../utils/topicScrollAnchor';

interface UseAccordionScrollAnchorOptions<T extends string | number = number> {
  elementIdPrefix: string;
  initialExpandedId?: T | null;
  gap?: number;
}

export function useAccordionScrollAnchor<T extends string | number = number>({
  elementIdPrefix,
  initialExpandedId = null,
  gap = 12,
}: UseAccordionScrollAnchorOptions<T>) {
  const [expandedId, setExpandedId] = useState<T | null>(initialExpandedId);
  const headerWrapperRef = useRef<HTMLDivElement | null>(null);
  const pendingExpandAnchorRef = useRef<{ id: T; prevViewportTop: number } | null>(null);

  useLayoutEffect(() => {
    const pending = pendingExpandAnchorRef.current;
    if (!pending || expandedId !== pending.id) return;
    pendingExpandAnchorRef.current = null;

    const el = document.getElementById(`${elementIdPrefix}${pending.id}`);
    if (!el) return;

    const compensatedScrollY = computeTopicAnchorCompensation({
      currentScrollY: window.scrollY,
      prevViewportTop: pending.prevViewportTop,
      newViewportTop: el.getBoundingClientRect().top,
    });

    if (Math.abs(compensatedScrollY - window.scrollY) > 0.5) {
      window.scrollTo({ top: compensatedScrollY, behavior: 'instant' as ScrollBehavior });
    }

    const rafId = window.requestAnimationFrame(() => {
      const freshEl = document.getElementById(`${elementIdPrefix}${pending.id}`);
      if (!freshEl) return;
      const headerBottom = headerWrapperRef.current?.getBoundingClientRect().bottom ?? 104;
      const targetScrollY = computeTopicHeaderTargetScroll({
        currentScrollY: window.scrollY,
        cardViewportTop: freshEl.getBoundingClientRect().top,
        headerBottom,
        gap,
      });
      if (Math.abs(targetScrollY - window.scrollY) > 2) {
        window.scrollTo({ top: targetScrollY, behavior: 'smooth' });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [elementIdPrefix, expandedId, gap]);

  const toggleExpand = useCallback(
    (id: T) => {
      if (expandedId === id) {
        pendingExpandAnchorRef.current = null;
        setExpandedId(null);
        return;
      }

      const el = document.getElementById(`${elementIdPrefix}${id}`);
      pendingExpandAnchorRef.current = el
        ? { id, prevViewportTop: el.getBoundingClientRect().top }
        : null;
      setExpandedId(id);
    },
    [elementIdPrefix, expandedId]
  );

  const scrollElementBelowHeader = useCallback(
    (id: T) => {
      const el = document.getElementById(`${elementIdPrefix}${id}`);
      if (!el) return;
      const headerBottom = headerWrapperRef.current?.getBoundingClientRect().bottom ?? 104;
      const targetTop = computeTopicHeaderTargetScroll({
        currentScrollY: window.scrollY,
        cardViewportTop: el.getBoundingClientRect().top,
        headerBottom,
        gap,
      });
      window.scrollTo({ top: targetTop, behavior: 'smooth' });
    },
    [elementIdPrefix, gap]
  );

  return {
    expandedId,
    setExpandedId,
    headerWrapperRef,
    toggleExpand,
    scrollElementBelowHeader,
  };
}
