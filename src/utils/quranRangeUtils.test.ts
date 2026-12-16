import test from 'node:test';
import assert from 'node:assert/strict';
import juzMapping from '../data/juz_mapping.json';
import {
  JUZ_30_END_SURAH,
  JUZ_30_START_SURAH,
  getBookmarkRoute,
  getJuzRoute,
  isJuz30FullPage,
  resolveActiveVerseFromAnchors,
  resolveJuzForVerse,
  resolveSurahRange,
  shouldShowInlineJuzBanner,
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

test('resolveJuzForVerse accurately resolves all 30 Juz boundaries and handles verse_0 Basmalah safely', () => {
  assert.equal(juzMapping.length, 30);

  for (const entry of juzMapping) {
    // Exact start verse must resolve to this Juz
    assert.equal(
      resolveJuzForVerse(entry.surah, entry.ayah),
      entry.juz,
      `Expected (${entry.surah}:${entry.ayah}) to resolve to Juz ${entry.juz}`
    );

    // Surahs where Juz begins at Ayah 1 MUST still resolve to the new Juz even if verse_0 (Basmalah) is passed
    if (entry.ayah === 1) {
      assert.equal(
        resolveJuzForVerse(entry.surah, 0),
        entry.juz,
        `Expected (${entry.surah}:0 Basmalah) to resolve to Juz ${entry.juz}`
      );
    } else {
      // Mid-surah Juz starts: previous ayah belongs to entry.juz - 1
      assert.equal(
        resolveJuzForVerse(entry.surah, entry.ayah - 1),
        entry.juz - 1,
        `Expected (${entry.surah}:${entry.ayah - 1}) to belong to Juz ${entry.juz - 1}`
      );
    }
  }

  // Spot check Juz 14 (15:1..16:128), Juz 15 (17:1..18:74), Juz 16 (18:75..20:135), Juz 30 end (114:6)
  assert.equal(resolveJuzForVerse(14, 52), 13);
  assert.equal(resolveJuzForVerse(15, 0), 14);
  assert.equal(resolveJuzForVerse(15, 1), 14);
  assert.equal(resolveJuzForVerse(16, 128), 14);
  assert.equal(resolveJuzForVerse(17, 0), 15);
  assert.equal(resolveJuzForVerse(17, 1), 15);
  assert.equal(resolveJuzForVerse(18, 74), 15);
  assert.equal(resolveJuzForVerse(18, 75), 16);
  assert.equal(resolveJuzForVerse(114, 6), 30);
});

test('shouldShowInlineJuzBanner renders mid-surah, transition, and Wird-start banners without duplicating top surah banner', () => {
  const juz14 = juzMapping.find((j) => j.juz === 14)!; // 15:1
  const juz16 = juzMapping.find((j) => j.juz === 16)!; // 18:75

  // Top of Surah 15 in normal view is handled by early Juz banner, so inline banner at idx=0 does not duplicate
  assert.equal(
    shouldShowInlineJuzBanner({
      juzEntry: juz14,
      isFocusMode: false,
      isFirstRendered: true,
      isSurahChanged: false,
      hasStartAyahParam: false,
    }),
    false
  );

  // When starting a Wird right at 15:1 (startAyahParam present), inline banner SHOULD render
  assert.equal(
    shouldShowInlineJuzBanner({
      juzEntry: juz14,
      isFocusMode: false,
      isFirstRendered: true,
      isSurahChanged: false,
      hasStartAyahParam: true,
    }),
    true
  );

  // Mid-surah Juz boundary (18:75) always renders when not in focus mode
  assert.equal(
    shouldShowInlineJuzBanner({
      juzEntry: juz16,
      isFocusMode: false,
      isFirstRendered: false,
      isSurahChanged: false,
      hasStartAyahParam: false,
    }),
    true
  );
});

test('resolveActiveVerseFromAnchors pins first verse near scroll top and finds nearest verse span when scrolled', () => {
  const anchors = [
    { surahId: 18, number: 73, top: -80, bottom: 20 },
    { surahId: 18, number: 74, top: 24, bottom: 180 },
    { surahId: 18, number: 75, top: 260, bottom: 420 },
  ];

  // Near top of page always returns first verse regardless of viewport height
  assert.deepEqual(resolveActiveVerseFromAnchors(anchors, 380, 0), { surahId: 18, number: 73 });

  // Scrolled so anchorY (380) falls inside verse 75
  assert.deepEqual(resolveActiveVerseFromAnchors(anchors, 380, 500), { surahId: 18, number: 75 });

  // Scrolled so anchorY (220) falls in the Juz divider gap between 74 (bottom=180) and 75 (top=260)
  // Distances are equal (40px); nearest deterministic match is selected without returning null
  const gapMatch = resolveActiveVerseFromAnchors(anchors, 220, 400);
  assert.ok(gapMatch !== null);
});
