import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import storiesData from '../data/stories.json';
import surahsData from '../data/surahs.json';
import versesSearchData from '../data/verses_search.json';
import {
  formatJuzLabel,
  formatQuranText,
  getAzkarButtonLabel,
  getDailyFeaturedStories,
  getDailyRotatedStaticVerse,
  isAyahInVerseRanges,
  JUZ_WORDS,
  normalizeArabic,
  splitQuranTextByStopMarks
} from './arabicUtils';

test('getDailyFeaturedStories returns 3 unique stories and never repeats on consecutive days', () => {
  const start = new Date(2026, 11, 1); // Dec 1, 2026
  let prevIds = new Set<string>();
  const allSeenIds = new Set<string>();

  for (let offset = 0; offset < 45; offset++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset);
    const picks = getDailyFeaturedStories(storiesData, day);

    assert.equal(picks.length, 3, `Expected 3 stories on day offset ${offset}`);
    const ids = new Set(picks.map((s) => s.id));
    assert.equal(ids.size, 3, `Expected 3 distinct stories on day offset ${offset}`);

    for (const id of ids) {
      assert.equal(
        prevIds.has(id),
        false,
        `Story "${id}" repeated on consecutive days (${offset - 1} -> ${offset})`
      );
      allSeenIds.add(id);
    }

    prevIds = ids;
  }

  assert.ok(
    allSeenIds.size >= 55,
    `Expected rich variety across 45 days, got only ${allSeenIds.size} unique stories`
  );
});

test('getDailyFeaturedStories is deterministic within the same calendar day', () => {
  const morning = new Date(2026, 11, 1, 6, 0, 0);
  const night = new Date(2026, 11, 1, 23, 59, 59);

  const a = getDailyFeaturedStories(storiesData, morning).map((s) => s.id);
  const b = getDailyFeaturedStories(storiesData, night).map((s) => s.id);

  assert.deepEqual(a, b);
});

test('getDailyFeaturedStories handles small pools safely', () => {
  assert.deepEqual(getDailyFeaturedStories([]), []);
  const twoStories = storiesData.slice(0, 2);
  assert.equal(getDailyFeaturedStories(twoStories).length, 2);
});

test('getDailyRotatedStaticVerse rotates incrementally across days', () => {
  const sample = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const d1 = getDailyRotatedStaticVerse(sample, new Date(2026, 11, 1));
  const d2 = getDailyRotatedStaticVerse(sample, new Date(2026, 11, 2));
  const d3 = getDailyRotatedStaticVerse(sample, new Date(2026, 11, 3));
  const d4 = getDailyRotatedStaticVerse(sample, new Date(2026, 11, 4));

  assert.notEqual(d1.id, d2.id);
  assert.notEqual(d2.id, d3.id);
  assert.equal(d1.id, d4.id);
});

test('formatQuranText preserves V3.0 Iqlab (including ayah-end), keeps native Kaf, and strips BOM / mid-verse non-Iqlab U+06E2', () => {
  // Strips BOM
  assert.equal(formatQuranText('\uFEFFبِسۡمِ ٱللَّهِ').includes('\uFEFF'), false);

  // Keeps native Kaf (\u0643) rather than replacing with broken U+06AA in KFGQPC_Hafs_V30
  assert.equal(formatQuranText('كِتَٰبࣱ').includes('\u06AA'), false);
  assert.equal(formatQuranText('كِتَٰبࣱ').includes('\u0643'), true);

  // Keeps Iqlab before Baa (same word, cross-word Noon, cross-word Tanween, ayah-end V2.2 Iqlab)
  assert.equal(formatQuranText('أَنۢبِـُٔونِي').includes('\u06E2'), true);
  assert.equal(formatQuranText('مِنۢ بَعۡدِ').includes('\u06E2'), true);
  assert.equal(formatQuranText('صُمُّۢ بُكۡمٌ').includes('\u06E2'), true);
  assert.equal(formatQuranText('كُفُوًا أَحَدُۢ').includes('\u06E2'), true);

  // Keeps Iqlab on Fathatan + silent Alif before Baa (e.g. 96:15, 2:95)
  assert.equal(formatQuranText('لَنَسۡفَعَۢا بِٱلنَّاصِيَةِ').includes('\u06E2'), true);
  assert.equal(formatQuranText('أَبَدَۢا بِمَا').includes('\u06E2'), true);

  // Removes legacy mid-verse sequential-tanween U+06E2 before Meem (Idgham) and other non-Baa letters
  assert.equal(formatQuranText('صَيِّبٍۢ مِّنَ').includes('\u06E2'), false);
  assert.equal(formatQuranText('ظُلُمَٰتٍۢ لَّا').includes('\u06E2'), false);
});

test('all 6236 ayahs match exact KFGQPC Medina Mushaf V3.0 waqf marks (including 7:35 without لا) and search normalizes V3.0 marks', () => {
  const waqfCounts: Record<string, number> = {
    '\u06D6': 0,
    '\u06D7': 0,
    '\u06D8': 0,
    '\u06D9': 0,
    '\u06DA': 0,
    '\u06DB': 0,
    '\u06DC': 0,
    '\u06E3': 0,
  };

  for (const meta of surahsData) {
    const filePath = path.resolve(process.cwd(), 'src/data/quran', `surah_${meta.number}.json`);
    const surahJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    for (let i = 1; i <= meta.versesCount; i++) {
      const text: string = surahJson.verse[`verse_${i}`];
      for (const ch of text) {
        if (ch in waqfCounts) waqfCounts[ch] += 1;
      }
    }
  }

  assert.deepEqual(waqfCounts, {
    '\u06D6': 1651, // صلى
    '\u06D7': 511,  // قلى
    '\u06D8': 21,   // مـ
    '\u06D9': 0,    // لا (removed in latest Medina Mushaf)
    '\u06DA': 2083, // ج
    '\u06DB': 6,    // تعانق الوقف
    '\u06DC': 7,    // س (السكت والسين العلوية)
    '\u06E3': 1,    // السين السفلية (المصيطرون 52:37)
  });

  // Verify Surah Al-A'raf 7:35 specifically has zero stop marks (no لا after ءَايَٰتِي)
  const surah7 = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/quran/surah_7.json'), 'utf8'));
  const ayah7_35: string = surah7.verse.verse_35;
  assert.equal(/[\u06D6-\u06DC]/.test(ayah7_35), false);

  // Verify Al-Haqqah 69:28 includes Saktah (\u06DC), Hud 11:41 includes V3.0 Imalah (\u065C), At-Tur 52:37 includes low Seen (\u06E3)
  const surah69 = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/quran/surah_69.json'), 'utf8'));
  assert.equal(surah69.verse.verse_28.includes('\u06DC'), true);
  const surah11 = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/quran/surah_11.json'), 'utf8'));
  assert.equal(surah11.verse.verse_41.includes('\u065C'), true);
  const surah52 = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'src/data/quran/surah_52.json'), 'utf8'));
  assert.equal(surah52.verse.verse_37.includes('\u06E3'), true);

  // Verify normalizeArabic strips KFGQPC V3.0 open-tanween and extended marks cleanly for search
  assert.equal(normalizeArabic('رُسُلࣱ مِّنكُمۡ'), 'رسل منكم');
  assert.equal(normalizeArabic('عَلِيمࣰا حَكِيمࣰا'), 'عليما حكيما');
  assert.equal(normalizeArabic('فِي ظُلُلࣲ مِّنَ'), 'في ظلل من');
  assert.equal(normalizeArabic('بِٱلۡأٓخِرَةِ'), 'بالاخره');
  assert.equal(normalizeArabic('مَالِيَهۡۜ'), 'ماليه');
  assert.equal(normalizeArabic('مَجۡرٜىٰهَا'), 'مجراها');
  assert.equal(normalizeArabic('مُوسَىٰ إِلَىٰ'), 'موسي الي');
  assert.equal(normalizeArabic('ٱلتَّوۡرَىٰةَ'), 'التوراه');
});

test('all 114 surahs and 6236 ayahs are intact with no BOM or missing verses', () => {
  assert.equal(surahsData.length, 114);
  let totalAyahs = 0;

  for (const meta of surahsData) {
    const filePath = path.resolve(process.cwd(), 'src/data/quran', `surah_${meta.number}.json`);
    const surahJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    assert.equal(surahJson.count, meta.versesCount);

    for (let i = 1; i <= meta.versesCount; i++) {
      const text = surahJson.verse[`verse_${i}`];
      assert.equal(typeof text, 'string');
      assert.ok(text.trim().length > 0, `Empty verse at ${meta.number}:${i}`);
      assert.equal(text.includes('\uFEFF'), false, `Unexpected BOM at ${meta.number}:${i}`);
      totalAyahs++;
    }
  }

  assert.equal(totalAyahs, 6236);
  const numberedSearchVerses = (versesSearchData as any[]).filter((v) => v.v > 0);
  assert.equal(numberedSearchVerses.length, 6236);
  assert.equal(
    (versesSearchData as any[]).some((v) => typeof v.t === 'string' && v.t.includes('\uFEFF')),
    false
  );
});

test('splitQuranTextByStopMarks isolates space-preceded stop marks and keeps word-internal U+06DC intact', () => {
  const segments = splitQuranTextByStopMarks('لَا رَيْبَ ۛ فِيهِ ۛ هُدًى');
  assert.deepEqual(segments, [
    { type: 'text', value: 'لَا رَيْبَ' },
    { type: 'stop', value: 'ۛ' },
    { type: 'text', value: ' فِيهِ' },
    { type: 'stop', value: 'ۛ' },
    { type: 'text', value: ' هُدًى' }
  ]);

  // Word-internal \u06DC (وَيَبْصُۜطُ in 2:245) has no preceding space and must NOT be split out
  const bastah = splitQuranTextByStopMarks('وَيَبْصُۜطُ وَإِلَيْهِ');
  assert.deepEqual(bastah, [{ type: 'text', value: 'وَيَبْصُۜطُ وَإِلَيْهِ' }]);
});

test('formatJuzLabel formats all 30 Juz names cleanly and handles null safely', () => {
  assert.equal(Object.keys(JUZ_WORDS).length, 30);
  assert.equal(formatJuzLabel(1), 'الجُزءُ الْأَوَّلُ');
  assert.equal(formatJuzLabel(30), 'الجُزءُ الثَّلَاثُونَ');
  assert.equal(formatJuzLabel(null), '');
});

test('isAyahInVerseRanges handles single verses, ranges, multi-range lists, Arabic commas, and null safely', () => {
  assert.equal(isAyahInVerseRanges(48, '48'), true);
  assert.equal(isAyahInVerseRanges(47, '48'), false);

  assert.equal(isAyahInVerseRanges(30, '30-39'), true);
  assert.equal(isAyahInVerseRanges(39, '30-39'), true);
  assert.equal(isAyahInVerseRanges(29, '30-39'), false);
  assert.equal(isAyahInVerseRanges(40, '30-39'), false);

  // Disjoint verses (e.g., Surah Al-Ahzab 21, 40 for prophet Muhammad story)
  assert.equal(isAyahInVerseRanges(21, '21, 40'), true);
  assert.equal(isAyahInVerseRanges(40, '21, 40'), true);
  assert.equal(isAyahInVerseRanges(22, '21, 40'), false);

  // Multi-range (e.g., Surah Taha 25-36, 90-94 for Harun story) and Arabic comma separator
  assert.equal(isAyahInVerseRanges(25, '25-36, 90-94'), true);
  assert.equal(isAyahInVerseRanges(36, '25-36, 90-94'), true);
  assert.equal(isAyahInVerseRanges(50, '25-36, 90-94'), false);
  assert.equal(isAyahInVerseRanges(90, '25-36، 90-94'), true);
  assert.equal(isAyahInVerseRanges(94, '25-36، 90-94'), true);
  assert.equal(isAyahInVerseRanges(95, '25-36، 90-94'), false);

  assert.equal(isAyahInVerseRanges(1, null), true);
  assert.equal(isAyahInVerseRanges(1, ''), true);
});

test('getAzkarButtonLabel switches to مرة أخرى for multi-count azkar in progress and تم القراءة when done', () => {
  assert.equal(getAzkarButtonLabel(0, 1), 'ابدأ العد');
  assert.equal(getAzkarButtonLabel(1, 1), 'تم القراءة');

  assert.equal(getAzkarButtonLabel(0, 3), 'ابدأ العد');
  assert.equal(getAzkarButtonLabel(1, 3), 'مرة أخرى');
  assert.equal(getAzkarButtonLabel(2, 3), 'مرة أخرى');
  assert.equal(getAzkarButtonLabel(3, 3), 'تم القراءة');

  assert.equal(getAzkarButtonLabel(0, 100), 'ابدأ العد');
  assert.equal(getAzkarButtonLabel(99, 100), 'مرة أخرى');
  assert.equal(getAzkarButtonLabel(100, 100), 'تم القراءة');
});
