import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveVerseSurahName } from './arabicUtils';

const dataDir = path.resolve(process.cwd(), 'src/data');
const tafsir: Record<string, string[]> = JSON.parse(
  fs.readFileSync(path.join(dataDir, 'tafsir_muyassar.json'), 'utf8')
);
const seraj: Record<string, Array<{ w: string; m: string }>> = JSON.parse(
  fs.readFileSync(path.join(dataDir, 'word_meanings_seraj.json'), 'utf8')
);
const staticTafsirs: Array<{
  surah: string;
  surah_number: number;
  ayah_number: number;
  text: string;
  explanation: string;
}> = JSON.parse(fs.readFileSync(path.join(dataDir, 'static_tafsirs.json'), 'utf8'));
const surahsMeta: Array<{ number: number; name: string }> = JSON.parse(
  fs.readFileSync(path.join(dataDir, 'surahs.json'), 'utf8')
);

const quranBySurah: Record<number, Record<string, string>> = {};
for (let s = 1; s <= 114; s++) {
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'quran', `surah_${s}.json`), 'utf8'));
  quranBySurah[s] = raw.verse;
}

function normalizeUthmaniSkeleton(str: string): string {
  return str
    .replace(/\u06E5/g, 'و')
    .replace(/\u06E6/g, 'ي')
    .replace(/[\uFEFF\u200B-\u200F\u2060\u0610-\u061A\u064B-\u065F\u08F0-\u08F2\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱٲٳٵاىؤئء]/g, '')
    .replace(/ة/g, 'ت')
    .replace(/ص/g, 'س')
    .replace(/[يو]+/g, '')
    .replace(/ل+/g, 'ل')
    .replace(/\s+/g, '');
}

test('tafsir_muyassar covers all 114 surahs and 6,236 ayahs with matching verse prefixes', () => {
  let total = 0;
  for (let s = 1; s <= 114; s++) {
    const arr = tafsir[String(s)];
    assert.ok(Array.isArray(arr), `Missing tafsir for surah ${s}`);
    const verseCount = Object.keys(quranBySurah[s]).filter((k) => k !== 'verse_0').length;
    assert.equal(arr.length, verseCount, `Surah ${s} tafsir length mismatch`);

    arr.forEach((entry, idx) => {
      const ayahNum = idx + 1;
      assert.ok(entry.trim().length > 10, `Empty/short tafsir at ${s}:${ayahNum}`);
      const m = entry.match(/^\s*(\d+)\s*[-–.)]/);
      assert.ok(m, `Missing ayah number prefix at ${s}:${ayahNum}`);
      assert.equal(Number(m[1]), ayahNum, `Prefix mismatch at ${s}:${ayahNum}`);
      total++;
    });
  }
  assert.equal(total, 6236);
});

test('Surah Al-Ahzab (33:39) has its own tafsir rather than duplicate of 33:3', () => {
  const t33_3 = tafsir['33'][2];
  const t33_39 = tafsir['33'][38];
  assert.notEqual(t33_39, t33_3);
  assert.ok(t33_39.startsWith('39- '));
  assert.match(t33_39, /رسالاتِ الله|رسالات الله/);
  assert.match(t33_39, /محاسبًا/);
});

test('word_meanings_seraj has zero misplaced words across all 3,654 ayahs', () => {
  const mismatches: string[] = [];

  for (const [key, items] of Object.entries(seraj)) {
    const [s, a] = key.split(':').map(Number);
    const verseText = quranBySurah[s]?.[`verse_${a}`];
    assert.ok(verseText, `Missing Quran verse for Seraj key ${key}`);
    assert.ok(Array.isArray(items) && items.length > 0, `Empty Seraj list at ${key}`);

    const verseSkel = normalizeUthmaniSkeleton(verseText);
    for (const item of items) {
      assert.ok(item.w.trim().length > 0 && item.m.trim().length > 0, `Empty word/meaning at ${key}`);
      if (item.w.includes('...')) continue;
      const wordSkel = normalizeUthmaniSkeleton(item.w);
      if (!verseSkel.includes(wordSkel)) {
        mismatches.push(`${key}: "${item.w}"`);
      }
    }
  }

  assert.deepEqual(mismatches, []);
});

test('static_tafsirs match exact contiguous Quran text for all 58 entries', () => {
  assert.equal(staticTafsirs.length, 58);

  for (const item of staticTafsirs) {
    const verseText = quranBySurah[item.surah_number]?.[`verse_${item.ayah_number}`];
    assert.ok(verseText, `Missing verse ${item.surah_number}:${item.ayah_number}`);
    assert.ok(
      verseText.includes(item.text),
      `Static tafsir text for ${item.surah_number}:${item.ayah_number} is not an exact Uthmani substring`
    );
    assert.ok(item.explanation.trim().length > 40);
  }
});

test('resolveVerseSurahName resolves true surah name for multi-surah Wird verses', () => {
  assert.equal(resolveVerseSurahName(surahsMeta, 113, 'الإخلاص'), 'الفلق');
  assert.equal(resolveVerseSurahName(surahsMeta, 33, 'البقرة'), 'الأحزاب');
  assert.equal(resolveVerseSurahName(surahsMeta, null, 'الفاتحة'), 'الفاتحة');
});
