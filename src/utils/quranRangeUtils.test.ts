import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JUZ_30_END_SURAH,
  JUZ_30_START_SURAH,
  getBookmarkRoute,
  getJuzRoute,
  isJuz30FullPage,
  resolveSurahRange
} from './quranRangeUtils';

test('isJuz30FullPage detects juz=30 mode on Surah 78', () => {
  assert.equal(isJuz30FullPage(78, '30', null, false), true);
  assert.equal(isJuz30FullPage(78, null, '114', false), true);
  assert.equal(isJuz30FullPage(78, null, null, false), false);
  assert.equal(isJuz30FullPage(78, null, '114', true), false);
  assert.equal(isJuz30FullPage(67, '30', null, false), false);
});

test('resolveSurahRange returns 78..114 for Juz 30 and single/wird ranges otherwise', () => {
  assert.deepEqual(resolveSurahRange(78, null, true), {
    startSurah: JUZ_30_START_SURAH,
    endSurah: JUZ_30_END_SURAH
  });
  assert.deepEqual(resolveSurahRange(78, null, false), { startSurah: 78, endSurah: 78 });
  assert.deepEqual(resolveSurahRange(112, '114', false), { startSurah: 112, endSurah: 114 });
});

test('getJuzRoute points Juz 30 to continuous full-page URL and others to starting surah/ayah', () => {
  assert.equal(getJuzRoute({ juz: 30, surah: 78, ayah: 1 }), '/surahs/78?juz=30');
  assert.equal(getJuzRoute({ juz: 29, surah: 67, ayah: 1 }), '/surahs/67?v=1');
  assert.equal(getJuzRoute({ juz: 2, surah: 2, ayah: 142 }), '/surahs/2?v=142');
});

test('getBookmarkRoute preserves Juz 30 full page for Juz 30 bookmarks', () => {
  assert.equal(getBookmarkRoute({ surahId: 78, verseNumber: 1, juzNumber: 30 }), '/surahs/78?juz=30');
  assert.equal(getBookmarkRoute({ surahId: 78, verseNumber: 12 }), '/surahs/78?v=12');
  assert.equal(getBookmarkRoute({ surahId: 112 }), '/surahs/112');
});
