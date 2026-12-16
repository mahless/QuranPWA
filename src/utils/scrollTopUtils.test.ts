import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LONG_PAGE_MIN_HEIGHT_RATIO,
  LONG_PAGE_MIN_OVERFLOW_PX,
  SCROLL_TO_TOP_THRESHOLD_PX,
  shouldShowScrollToTop,
} from './scrollTopUtils';

test('shouldShowScrollToTop remains hidden on short pages even if scrolled slightly', () => {
  assert.equal(
    shouldShowScrollToTop({
      scrollY: 100,
      scrollHeight: 900,
      innerHeight: 844,
      modalCount: 0,
    }),
    false
  );

  // Page barely taller than viewport (below min overflow / ratio)
  assert.equal(
    shouldShowScrollToTop({
      scrollY: 320,
      scrollHeight: 844 + LONG_PAGE_MIN_OVERFLOW_PX - 50,
      innerHeight: 844,
      modalCount: 0,
    }),
    false
  );
});

test('shouldShowScrollToTop appears on long pages only after scrolling past threshold and no modals are open', () => {
  const longScrollHeight = Math.ceil(844 * LONG_PAGE_MIN_HEIGHT_RATIO) + 400;

  assert.equal(
    shouldShowScrollToTop({
      scrollY: 0,
      scrollHeight: longScrollHeight,
      innerHeight: 844,
      modalCount: 0,
    }),
    false
  );

  assert.equal(
    shouldShowScrollToTop({
      scrollY: SCROLL_TO_TOP_THRESHOLD_PX - 1,
      scrollHeight: longScrollHeight,
      innerHeight: 844,
      modalCount: 0,
    }),
    false
  );

  assert.equal(
    shouldShowScrollToTop({
      scrollY: SCROLL_TO_TOP_THRESHOLD_PX,
      scrollHeight: longScrollHeight,
      innerHeight: 844,
      modalCount: 0,
    }),
    true
  );

  // Hidden when a modal is open
  assert.equal(
    shouldShowScrollToTop({
      scrollY: SCROLL_TO_TOP_THRESHOLD_PX + 500,
      scrollHeight: longScrollHeight,
      innerHeight: 844,
      modalCount: 1,
    }),
    false
  );
});
