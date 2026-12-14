import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import storiesData from '../data/stories.json';
import surahsData from '../data/surahs.json';
import { isAyahInVerseRanges } from './arabicUtils';

const dataDir = path.resolve(process.cwd(), 'src/data');
const quranBySurah: Record<number, string[]> = {};

for (const meta of surahsData) {
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'quran', `surah_${meta.number}.json`), 'utf8'));
  const verses: string[] = [];
  for (let i = 1; i <= meta.versesCount; i++) {
    verses.push(raw.verse[`verse_${i}`]);
  }
  quranBySurah[meta.number] = verses;
}

function normalizeForQuoteCheck(s: string): string {
  return s
    .replace(/\u06E5/g, 'و')
    .replace(/\u06E6/g, 'ي')
    .replace(/[\uFEFF\u200B-\u200F\u2060\u0610-\u061A\u064B-\u065F\u08F0-\u08F2\u0670\u06D6-\u06ED\u0640*]/g, '')
    .replace(/[أإآٱٲٳٵاىؤئء]/g, '')
    .replace(/ة/g, 'ت')
    .replace(/ص/g, 'س')
    .replace(/[يو]+/g, '')
    .replace(/ل+/g, 'ل')
    .replace(/\s+/g, '');
}

function normalizeConsonantalLight(s: string): string {
  // Keeps prefixes like ف / و / ب / ك / ل and core consonants (strips only vowels, tashkeel, hamza seats, and dagger/uthmani alif)
  return s
    .replace(/\u06E5/g, 'و')
    .replace(/\u06E6/g, 'ي')
    .replace(/[\uFEFF\u200B-\u200F\u2060\u0610-\u061A\u064B-\u065F\u08F0-\u08F2\u0670\u06D6-\u06ED\u0640*]/g, '')
    .replace(/[أإآٱٲٳٵ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, '');
}

const surahNormalizedFull: Record<number, string> = {};
for (let s = 1; s <= 114; s++) {
  surahNormalizedFull[s] = normalizeForQuoteCheck(quranBySurah[s].join(' '));
}

test('all 61 stories have complete metadata and zero corrupted/non-Arabic script glyphs', () => {
  assert.equal(storiesData.length, 61);
  const seenIds = new Set<string>();

  for (const story of storiesData) {
    assert.ok(story.id.trim().length > 0);
    assert.equal(seenIds.has(story.id), false, `Duplicate story id: ${story.id}`);
    seenIds.add(story.id);

    assert.ok(story.title.trim().length > 0, `Empty title in ${story.id}`);
    assert.ok(story.summary.trim().length > 50, `Short summary in ${story.id}`);
    assert.ok(story.content.trim().length >= 700, `Short content in ${story.id} (${story.content.length})`);
    assert.ok(Array.isArray(story.characters) && story.characters.length > 0, `No characters in ${story.id}`);
    assert.ok(Array.isArray(story.references) && story.references.length > 0, `No references in ${story.id}`);

    const combined = `${story.title}\n${story.summary}\n${story.content}`;
    assert.equal(combined.includes('ټ'), false, `Unexpected Pashto glyph in ${story.id}`);
    assert.equal(combined.includes('\uFFFD'), false, `Replacement glyph in ${story.id}`);
  }
});

test('all story Quran references point to valid surahs and in-bounds verse ranges', () => {
  const surahMap = new Map(surahsData.map((s) => [s.name, s]));

  for (const story of storiesData) {
    for (const ref of story.references) {
      const meta = surahMap.get(ref.surah);
      assert.ok(meta, `Unknown surah "${ref.surah}" in ${story.id}`);

      const nums = ref.verses.match(/\d+/g)?.map(Number) ?? [];
      assert.ok(nums.length > 0, `Empty verse spec "${ref.verses}" in ${story.id}`);

      for (const n of nums) {
        assert.ok(
          n >= 1 && n <= meta.versesCount,
          `Out-of-bounds verse ${n} for surah ${ref.surah} (max ${meta.versesCount}) in ${story.id}`
        );
        assert.equal(
          isAyahInVerseRanges(n, ref.verses),
          true,
          `isAyahInVerseRanges failed for endpoint ${n} in "${ref.verses}" (${story.id})`
        );
      }
    }
  }

  // Specific check: hijra should not cite weak/unverified يس:9
  const hijra = storiesData.find((s) => s.id === 'hijra');
  assert.ok(hijra);
  assert.equal(
    hijra.references.some((r) => r.surah === 'يس'),
    false
  );
});

function cleanRawSurahVerse(v: string): string {
  return v
    .replace(/\uFEFF/g, '')
    .replace(/\u06DE/g, '')
    .replace(/\u06E2/g, (m, off, str) => {
      for (let i = off + 1; i < str.length; i++) {
        if (/[\u0621-\u064A\u0671]/.test(str[i])) {
          return str[i] === '\u0628' ? m : '';
        }
      }
      return '';
    })
    .trim();
}

const surahStrictJoined: Record<number, string> = {};
const surahStrictNoLeadShadda: Record<number, string> = {};
for (let s = 1; s <= 114; s++) {
  const joined = quranBySurah[s].map(cleanRawSurahVerse).join(' * ');
  surahStrictJoined[s] = joined;
  surahStrictNoLeadShadda[s] = joined.replace(/(^|\s)([\u0621-\u064A\u0671])\u0651/g, '$1$2');
}

test('every braced {Quran quote} in stories matches authentic verses in strict Rasm Uthmani without conflation or omitted prefixes', () => {
  let totalQuotes = 0;

  for (const story of storiesData) {
    const quotes = [...story.content.matchAll(/\{([^}]+)\}/g)];
    for (const match of quotes) {
      totalQuotes++;
      const quote = match[1];

      // Must not start with a contextual idgham shadda on its first letter
      assert.equal(
        /^[\u0621-\u064A\u0671]\u0651/.test(quote),
        false,
        `Quote starts with contextual shadda in ${story.id}: ${quote}`
      );
      // Must not have leading/trailing spaces or boundary waqf marks
      assert.equal(
        /^\s|\s$|^[\u06D6-\u06DC]|[\u06D6-\u06DC]$/.test(quote),
        false,
        `Quote has leading/trailing space or waqf mark in ${story.id}: ${quote}`
      );

      // Must match verbatim in Rasm Uthmani inside surah_*.json
      let strictFound = false;
      for (let s = 1; s <= 114; s++) {
        if (surahStrictJoined[s].includes(quote) || surahStrictNoLeadShadda[s].includes(quote)) {
          strictFound = true;
          break;
        }
      }
      assert.ok(strictFound, `Braced quote is not exact Rasm Uthmani in ${story.id}: ${quote}`);

      const norm = normalizeForQuoteCheck(quote);
      let found = false;
      for (let s = 1; s <= 114; s++) {
        if (surahNormalizedFull[s].includes(norm)) {
          found = true;
          break;
        }
      }
      assert.ok(found, `Braced Quran quote did not match any surah in ${story.id}: ${quote}`);
    }
  }

  assert.ok(totalQuotes >= 209, `Expected >= 209 braced Quran quotes, got ${totalQuotes}`);

  const hasUthmaniQuote = (storyId: string, expected: string) => {
    const story = storiesData.find((s) => s.id === storyId);
    assert.ok(story, `Missing story ${storyId}`);
    assert.ok(
      story.content.normalize('NFC').includes(expected.normalize('NFC')),
      `Expected ${storyId} to include ${expected}`
    );
  };

  // Regression guards for exact KFGQPC V3.0 Rasm Uthmani quotes
  hasUthmaniQuote('samiri_calf', '{فَإِنَّ لَكَ فِي ٱلۡحَيَوٰةِ أَن تَقُولَ لَا مِسَاسَ}');
  hasUthmaniQuote('people_madyan', '{وَيَٰقَوۡمِ أَوۡفُواْ ٱلۡمِكۡيَالَ وَٱلۡمِيزَانَ بِٱلۡقِسۡطِۖ وَلَا تَبۡخَسُواْ ٱلنَّاسَ أَشۡيَآءَهُمۡ}');
  hasUthmaniQuote('people_madyan', '{أَصَلَوٰتُكَ تَأۡمُرُكَ');
  hasUthmaniQuote('harun', '{ٱخۡلُفۡنِي فِي قَوۡمِي وَأَصۡلِحۡ وَلَا تَتَّبِعۡ سَبِيلَ ٱلۡمُفۡسِدِينَ}');
  hasUthmaniQuote('queen_sheba_throne', '{ٱلَّذِي عِندَهُۥ عِلۡمࣱ مِّنَ ٱلۡكِتَٰبِ}');
  hasUthmaniQuote('adam', '{أَتَجۡعَلُ فِيهَا مَن يُفۡسِدُ فِيهَا وَيَسۡفِكُ ٱلدِّمَآءَ وَنَحۡنُ نُسَبِّحُ بِحَمۡدِكَ وَنُقَدِّسُ لَكَ}');
  hasUthmaniQuote('ibrahim', '{بَلۡ فَعَلَهُۥ كَبِيرُهُمۡ هَٰذَا فَسۡـَٔلُوهُمۡ إِن كَانُواْ يَنطِقُونَ}');
  hasUthmaniQuote('lot', '{لَقَدۡ عَلِمۡتَ مَا لَنَا فِي بَنَاتِكَ مِنۡ حَقࣲّ وَإِنَّكَ لَتَعۡلَمُ مَا نُرِيدُ}');
  hasUthmaniQuote('ishaq', '{كَذَٰلِكِ قَالَ رَبُّكِۖ إِنَّهُۥ هُوَ ٱلۡحَكِيمُ ٱلۡعَلِيمُ}');
  hasUthmaniQuote('yusuf', '{رَبِّ قَدۡ ءَاتَيۡتَنِي مِنَ ٱلۡمُلۡكِ وَعَلَّمۡتَنِي مِن تَأۡوِيلِ ٱلۡأَحَادِيثِۚ فَاطِرَ ٱلسَّمَٰوَٰتِ وَٱلۡأَرۡضِ أَنتَ وَلِيِّۦ فِي ٱلدُّنۡيَا وَٱلۡأٓخِرَةِۖ تَوَفَّنِي مُسۡلِمࣰا وَأَلۡحِقۡنِي بِٱلصَّٰلِحِينَ}');

  const lot = storiesData.find((s) => s.id === 'lot');
  assert.ok(lot?.references.some((r) => r.surah === 'النمل' && r.verses.includes('56')));

  const adWind = storiesData.find((s) => s.id === 'people_ad_wind');
  assert.equal(normalizeConsonantalLight(adWind?.summary ?? '').includes('ثلجيه'), false);

  const isra = storiesData.find((s) => s.id === 'isra_miraj');
  assert.equal((isra?.content ?? '').includes('لم يبلغه جبريل نفسه'), false);
  assert.ok((isra?.content ?? '').includes('برفقة جبريل عليه السلام'));

  const cow = storiesData.find((s) => s.id === 'cow_bani_israel');
  assert.ok((cow?.content ?? '').includes('ذكرت كتب التفسير'));

  const throne = storiesData.find((s) => s.id === 'queen_sheba_throne');
  assert.ok((throne?.content ?? '').includes('ذكر غير واحد من المفسرين'));
});

