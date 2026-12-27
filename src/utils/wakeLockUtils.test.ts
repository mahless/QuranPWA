import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isReadingRoute,
  isWakeLockSupported,
  shouldHoldWakeLock,
} from './wakeLockUtils';

test('isWakeLockSupported checks for navigator.wakeLock.request safely', () => {
  assert.equal(isWakeLockSupported(null), false);
  assert.equal(isWakeLockSupported(undefined), false);
  assert.equal(isWakeLockSupported({}), false);
  assert.equal(isWakeLockSupported({ wakeLock: undefined }), false);
  assert.equal(
    isWakeLockSupported({
      wakeLock: { request: async () => ({ release: async () => {} }) },
    }),
    true
  );
});

test('isReadingRoute activates on all reading screens and skips pure index/search screens', () => {
  // Reading screens
  assert.equal(isReadingRoute('/surahs/1'), true);
  assert.equal(isReadingRoute('/surahs/78?juz=30'), true);
  assert.equal(isReadingRoute('/surahs/2?wird=true&startAyah=1'), true);
  assert.equal(isReadingRoute('/stories/musa'), true);
  assert.equal(isReadingRoute('/rulings'), true);
  assert.equal(isReadingRoute('/heart-message'), true);
  assert.equal(isReadingRoute('/library/azkar/morning'), true);
  assert.equal(isReadingRoute('/library/best-dhikr'), true);
  assert.equal(isReadingRoute('/library/hadith'), true);
  assert.equal(isReadingRoute('/library/hadith?id=476'), true);
  assert.equal(isReadingRoute('/library/static-tafsirs'), true);
  assert.equal(isReadingRoute('/library/ruqyah'), true);
  assert.equal(isReadingRoute('/library/prophet-muhammad'), true);

  // Non-reading list/utility screens
  assert.equal(isReadingRoute('/'), false);
  assert.equal(isReadingRoute('/surahs'), false);
  assert.equal(isReadingRoute('/surahs/'), false);
  assert.equal(isReadingRoute('/stories'), false);
  assert.equal(isReadingRoute('/stories/'), false);
  assert.equal(isReadingRoute('/library'), false);
  assert.equal(isReadingRoute('/library/azkar/'), false);
  assert.equal(isReadingRoute('/search'), false);
  assert.equal(isReadingRoute('/verse-search'), false);
  assert.equal(isReadingRoute('/bookmarks'), false);
  assert.equal(isReadingRoute('/wird'), false);
  assert.equal(isReadingRoute(''), false);
});

test('shouldHoldWakeLock requires enabled preference, visible document, and reading route', () => {
  assert.equal(
    shouldHoldWakeLock({ enabled: true, pathname: '/surahs/18', visibilityState: 'visible' }),
    true
  );
  assert.equal(
    shouldHoldWakeLock({ enabled: false, pathname: '/surahs/18', visibilityState: 'visible' }),
    false
  );
  assert.equal(
    shouldHoldWakeLock({ enabled: true, pathname: '/surahs/18', visibilityState: 'hidden' }),
    false
  );
  assert.equal(
    shouldHoldWakeLock({ enabled: true, pathname: '/', visibilityState: 'visible' }),
    false
  );
});
