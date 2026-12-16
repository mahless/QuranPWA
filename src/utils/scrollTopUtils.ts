export const LONG_PAGE_MIN_HEIGHT_RATIO = 1.4;
export const LONG_PAGE_MIN_OVERFLOW_PX = 360;
export const SCROLL_TO_TOP_THRESHOLD_PX = 300;
export const SCROLL_TO_TOP_EVENT = 'app:scroll-to-top';

export interface ScrollToTopVisibilityInput {
  scrollY: number;
  scrollHeight: number;
  innerHeight: number;
  modalCount?: number;
}

/**
 * Shows the circular scroll-to-top button only on pages with genuinely long
 * scrollable content and after the user has scrolled past the threshold.
 */
export function shouldShowScrollToTop({
  scrollY,
  scrollHeight,
  innerHeight,
  modalCount = 0,
}: ScrollToTopVisibilityInput): boolean {
  if (modalCount > 0) return false;
  if (
    !Number.isFinite(scrollY) ||
    !Number.isFinite(scrollHeight) ||
    !Number.isFinite(innerHeight) ||
    innerHeight <= 0
  ) {
    return false;
  }

  const overflow = scrollHeight - innerHeight;
  const isLongPage =
    overflow >= LONG_PAGE_MIN_OVERFLOW_PX &&
    scrollHeight >= innerHeight * LONG_PAGE_MIN_HEIGHT_RATIO;

  if (!isLongPage) return false;
  return scrollY >= SCROLL_TO_TOP_THRESHOLD_PX;
}
