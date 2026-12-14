import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isClampedTextOverflowing } from '../utils/topicScrollAnchor';

export function useClampedOverflow<T extends string | number>(
  expandedId: T | null,
  deps: readonly unknown[] = []
) {
  const refsMap = useRef<Map<T, HTMLElement>>(new Map());
  const [overflowingIds, setOverflowingIds] = useState<Set<T>>(() => new Set());

  const registerTextRef = useCallback(
    (id: T) => (el: HTMLElement | null) => {
      if (el) {
        refsMap.current.set(id, el);
      } else {
        refsMap.current.delete(id);
      }
    },
    []
  );

  const measureOverflow = useCallback(() => {
    setOverflowingIds((prev) => {
      const next = new Set<T>();
      refsMap.current.forEach((el, id) => {
        if (id === expandedId) {
          if (prev.has(id)) {
            next.add(id);
          }
          return;
        }
        if (isClampedTextOverflowing(el.scrollHeight, el.clientHeight)) {
          next.add(id);
        }
      });

      if (next.size === prev.size) {
        let identical = true;
        for (const id of next) {
          if (!prev.has(id)) {
            identical = false;
            break;
          }
        }
        if (identical) return prev;
      }

      return next;
    });
  }, [expandedId]);

  useLayoutEffect(() => {
    measureOverflow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measureOverflow, ...deps]);

  useEffect(() => {
    let cancelled = false;
    const handleResize = () => {
      if (!cancelled) measureOverflow();
    };
    window.addEventListener('resize', handleResize);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measureOverflow();
      });
    }
    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
    };
  }, [measureOverflow]);

  return { overflowingIds, registerTextRef };
}
