import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import surahsData from '../data/surahs.json';
import ruqyahData from '../data/ruqyah.json';
import prophetData from '../data/prophet_muhammad.json';
import azkarData from '../data/azkar.json';
import staticTafsirs from '../data/static_tafsirs.json';
import rulingsData from '../data/rulings.json';
import dailyData from '../data/daily_data.json';
import wordMeaningsSeraj from '../data/word_meanings_seraj.json';
import tafsirMuyassar from '../data/tafsir_muyassar.json';
import hadithData from '../data/hadith/hadith01.json';
import { isAyahInVerseRanges } from './arabicUtils';

const dataDir = path.resolve(process.cwd(), 'src/data');
const quranBySurah: Record<number, string[]> = {};
const surahByName = new Map<string, { number: number; verses: string[] }>();

for (const meta of surahsData) {
  const raw = JSON.parse(fs.readFileSync(path.join(dataDir, 'quran', `surah_${meta.number}.json`), 'utf8'));
  const verses: string[] = [];
  for (let i = 1; i <= meta.versesCount; i++) {
    verses.push(raw.verse[`verse_${i}`]);
  }
  quranBySurah[meta.number] = verses;
  surahByName.set(meta.name, { number: meta.number, verses });
  surahByName.set(meta.name.replace(/^سورة\s+/, ''), { number: meta.number, verses });
}

test('ruqyah.json has exact Uthmani Quran texts and authentic Sahih Muslim / Bukhari sources', () => {
  assert.equal(ruqyahData.length, 10);

  const expectedQuranById: Record<string, string> = {
    '1': quranBySurah[1].join('  '),
    '2': quranBySurah[2][254],
    '3': [quranBySurah[2][284], quranBySurah[2][285]].join('  '),
    '4': quranBySurah[112].join('  '),
    '5': quranBySurah[113].join('  '),
    '6': quranBySurah[114].join('  '),
  };

  for (const item of ruqyahData) {
    assert.ok(item.title.trim().length > 0);
    assert.ok(item.source.trim().length > 0);
    if (item.type === 'quran') {
      assert.equal(item.text, expectedQuranById[item.id], `Ruqyah Quran mismatch for id=${item.id}`);
    }
  }

  // Ensure #10 matches Sahih Muslim (2202) verbatim ("أعوذ بالله وقدرته")
  const painRuqyah = ruqyahData.find((item) => item.id === '10');
  assert.ok(painRuqyah);
  assert.ok(painRuqyah.text.includes('أعوذ بالله وقدرته من شر ما أجد وأحاذر'));
  assert.equal(painRuqyah.text.includes('بعزة الله'), false);
  assert.ok(painRuqyah.source.includes('2202'));
});

test('prophet_muhammad.json has verified Quranic references, Uthmani inline quotes, and no historical/linguistic regressions', () => {
  const allSurahJoined = Object.values(quranBySurah).map((v) => v.join('  '));
  let topicCount = 0;

  for (const section of prophetData.sections) {
    for (const topic of section.topics) {
      topicCount++;
      assert.ok(topic.title.trim().length > 0);
      assert.ok(topic.content.trim().length > 80);

      // Every structured reference must match surah_*.json byte-for-byte
      for (const ref of topic.references ?? []) {
        const surah = surahByName.get(ref.surah);
        assert.ok(surah, `Unknown surah "${ref.surah}" in ${topic.title}`);
        const actual = surah.verses[ref.ayah - 1];
        assert.ok(actual, `Out-of-bounds ayah ${ref.ayah} for ${ref.surah} in ${topic.title}`);
        assert.equal(ref.text, actual, `Reference mismatch in ${topic.title} (${ref.surah}:${ref.ayah})`);
      }

      // Every inline {quote} must exist verbatim in Uthmani surah_*.json
      const inlineQuotes = [...topic.content.matchAll(/\{([^}]+)\}/g)];
      for (const match of inlineQuotes) {
        const quote = match[1];
        const found = allSurahJoined.some((surahText) => surahText.includes(quote));
        assert.ok(found, `Inline Uthmani quote not found verbatim in surah_*.json (${topic.title}): ${quote}`);
      }

      // Regression checks against known typos, inverted claims, and unattributed Seerah quotes
      assert.equal(topic.content.includes('هذا التربية'), false);
      assert.equal(topic.content.includes('شؤونوهم'), false);
      assert.equal(topic.content.includes('يطيل السجود إذا سمع بكاء طفل'), false);
      assert.equal(topic.content.includes('ووصى بالنساء'), false);
      if (topic.content.includes('اذهبوا فأنتم الطلقاء')) {
        assert.ok(topic.content.includes('كما ورد في كتب السيرة'), `${topic.title} must attribute الطلقاء to كتب السيرة`);
      }
    }
  }

  assert.equal(topicCount, 45);
});

test('azkar.json has valid Uthmani verse entries, accurate Muslim 2723/2018 citations, and clean ergonomic sleep counters', () => {
  const categories = Object.entries(azkarData) as Array<[string, Array<any>]>;
  assert.ok(categories.length >= 10);

  for (const [category, items] of categories) {
    const seenIds = new Set<number>();
    for (const item of items) {
      assert.equal(seenIds.has(item.id), false, `Duplicate ID ${item.id} in ${category}`);
      seenIds.add(item.id);
      assert.ok(Number.isInteger(item.count) && item.count > 0, `Invalid count in ${category}:${item.id}`);
      assert.ok(item.text.trim().length > 0, `Empty text in ${category}:${item.id}`);
      assert.ok((item.note ?? '').trim().length > 0, `Missing citation note in ${category}:${item.id}`);
      if (item.isVerse) {
        assert.equal(item.text.includes('{'), false, `Raw curly brace in verse ${category}:${item.id}`);
      } else {
        const inlineQuotes = [...item.text.matchAll(/\{([^}]+)\}/g)];
        for (const match of inlineQuotes) {
          for (const part of match[1].split('*').map((s: string) => s.trim())) {
            const found = Object.values(quranBySurah).some((verses) =>
              verses.some((v) => v.includes(part))
            );
            assert.ok(found, `Azkar Uthmani quote mismatch (${category}:${item.id}): ${part}`);
          }
        }
      }

      if (item.isVerse) {
        assert.equal(item.text.includes('*'), false, `Raw asterisk in Uthmani verse ${category}:${item.id}`);
        if (item.id === 1 || item.id === 100) assert.equal(item.text, quranBySurah[2][254]);
        if (item.id === 2) assert.equal(item.text, quranBySurah[112].join('  '));
        if (item.id === 3) assert.equal(item.text, quranBySurah[113].join('  '));
        if (item.id === 4) assert.equal(item.text, quranBySurah[114].join('  '));
      }
    }
  }

  // Morning/Evening #5 must use Sahih Muslim plural "أمسينا وأمسى الملك لله"
  const item5 = azkarData.morning_evening.find((i) => i.id === 5);
  assert.ok(item5?.note.includes('أمسينا وأمسى الملك لله'));
  assert.equal(item5?.note.includes('أمسيت'), false);

  // Sleep category includes Ayat al-Kursi and 33/33/34 ergonomic counters
  assert.ok(azkarData.sleep.some((i) => i.id === 100 && i.isVerse));
  assert.equal(
    azkarData.sleep.filter((i) => [105, 106, 107].includes(i.id)).reduce((sum, i) => sum + i.count, 0),
    100
  );

  // Home entry uses authentic Sahih Muslim (2018) rather than weak Abu Dawud 5096
  const homeEntry = azkarData.home.find((i) => i.id === 402);
  assert.ok(homeEntry?.note.includes('2018'));

  // #13 includes Sahih Muslim (1884) corroboration note
  const dhikr13 = azkarData.morning_evening.find((i) => i.id === 13);
  assert.ok(dhikr13?.note.includes('1884'));
});

test('static_tafsirs.json has verified Uthmani excerpts and clean Arabic punctuation and grammar', () => {
  assert.equal(staticTafsirs.length, 58);

  for (const entry of staticTafsirs) {
    const surahVerses = quranBySurah[entry.surah_number];
    assert.ok(surahVerses, `Unknown surah_number ${entry.surah_number}`);
    const fullAyah = surahVerses[entry.ayah_number - 1];
    assert.ok(fullAyah, `Out-of-bounds ayah ${entry.surah_number}:${entry.ayah_number}`);
    assert.ok(
      fullAyah.includes(entry.text),
      `Uthmani substring mismatch at ${entry.surah_number}:${entry.ayah_number}`
    );

    assert.equal(entry.explanation.includes(','), false, `ASCII comma found in ${entry.surah} ${entry.ayah_number}`);
    assert.equal(entry.explanation.includes('دعاءهم ويرى حاله'), false);
    assert.equal(entry.explanation.includes('قوة وليست ضعف'), false);
    assert.equal(entry.explanation.includes('ووفقه للخير في حياتهم'), false);
    assert.equal(entry.explanation.includes('عن ما '), false);
  }
});

test('rulings.json has unique entries, accurate fiqh/Quran references, and valid in-bounds ranges', () => {
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const seenSummaries = new Set<string>();

  for (const ruling of rulingsData) {
    assert.equal(seenIds.has(ruling.id), false, `Duplicate ruling id: ${ruling.id}`);
    assert.equal(seenTitles.has(ruling.title), false, `Duplicate ruling title: ${ruling.title}`);
    assert.equal(seenSummaries.has(ruling.summary), false, `Duplicate ruling summary: ${ruling.id}`);
    seenIds.add(ruling.id);
    seenTitles.add(ruling.title);
    seenSummaries.add(ruling.summary);

    assert.equal(ruling.summary.includes('الغش أو الغش'), false);

    for (const ref of ruling.references) {
      const verses = quranBySurah[ref.surah];
      assert.ok(verses, `Unknown surah ${ref.surah} in ruling ${ruling.id}`);
      const nums = String(ref.verses).match(/\d+/g)?.map(Number) ?? [];
      assert.ok(nums.length > 0, `Empty verse range in ${ruling.id}`);
      for (const n of nums) {
        assert.ok(n >= 1 && n <= verses.length, `Out-of-bounds ayah ${ref.surah}:${n} in ${ruling.id}`);
        assert.equal(isAyahInVerseRanges(n, ref.verses), true);
      }
    }
  }

  // Critical fiqh and reference regression guards
  const inheritance = rulingsData.find((r) => r.id === 'inheritance');
  assert.ok(inheritance);
  assert.equal(inheritance.summary.includes('بالتساوي'), false);

  const truthInSpeech = rulingsData.find((r) => r.id === 'truth_in_speech');
  assert.ok(truthInSpeech);
  assert.equal(truthInSpeech.references.some((r) => r.surah === 24 && r.verses === '30'), false);
  assert.ok(truthInSpeech.references.some((r) => r.surah === 9 && r.verses === '119'));

  const animals = rulingsData.find((r) => r.id === 'good_treatment_animals');
  assert.ok(animals);
  assert.equal(animals.references.some((r) => r.surah === 6 && r.verses === '141'), false);
  assert.ok(animals.references.some((r) => r.surah === 6 && r.verses === '38'));
});

test('daily_data.json, static_tafsirs.json, rulings.json, tafsir_muyassar.json, and word_meanings_seraj.json inline quotes match Rasm Uthmani verbatim', () => {
  const allSurahJoined = Object.values(quranBySurah).map((v) => v.join('  '));

  const assertBracedUthmani = (label: string, text: string) => {
    for (const match of text.matchAll(/\{([^}]+)\}/g)) {
      for (const segment of match[1].split('*').map((s) => s.trim()).filter(Boolean)) {
        const found = allSurahJoined.some((surahText) => surahText.includes(segment));
        assert.ok(found, `Inline Uthmani quote not found verbatim in surah_*.json (${label}): ${segment}`);
      }
    }
  };

  for (const day of dailyData.monthly_content) {
    for (const period of ['morning', 'evening'] as const) {
      const entry = day[period];
      const surah = surahByName.get(entry.surah);
      assert.ok(surah, `Unknown surah "${entry.surah}" in daily_data day ${day.day} ${period}`);
      for (const segment of entry.verse.split('*').map((s) => s.trim()).filter(Boolean)) {
        const found = surah.verses.some((v) => v.includes(segment));
        assert.ok(found, `Daily verse not in Rasm Uthmani for ${entry.surah} (day ${day.day} ${period}): ${segment}`);
      }
      for (const dhikr of entry.adhkar) {
        assertBracedUthmani(`daily_data day ${day.day} ${period} adhkar`, dhikr);
        assert.equal(dhikr.includes('باسم الله الذي لا يضر'), false, `Use "بسم الله" on day ${day.day}`);
        assert.equal(dhikr.includes('فتحها ونصرها'), false, `Avoid disputed Day 12 evening wording on day ${day.day}`);
      }
    }
    assert.equal(day.motivation.includes('لما بقى'), false, `Typo "لما بقى" on day ${day.day}`);
    assertBracedUthmani(`daily_data day ${day.day} motivation`, day.motivation);
  }

  for (const fv of dailyData.friday_special.verses) {
    const found = allSurahJoined.some((surahText) => surahText.includes(fv));
    assert.ok(found, `Friday special verse not in Rasm Uthmani: ${fv}`);
  }

  for (const entry of staticTafsirs) {
    assertBracedUthmani(`static_tafsirs ${entry.surah}:${entry.ayah_number}`, entry.explanation);
  }

  for (const ruling of rulingsData) {
    assertBracedUthmani(`ruling ${ruling.id}`, ruling.summary);
  }

  for (const [key, list] of Object.entries(wordMeaningsSeraj as Record<string, Array<{ w: string; m: string }>>)) {
    for (const item of list) {
      assertBracedUthmani(`word_meanings_seraj ${key}`, item.m);
    }
  }

  for (const [surahNum, arr] of Object.entries(tafsirMuyassar as Record<string, string[]>)) {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].includes('{')) {
        assertBracedUthmani(`tafsir_muyassar ${surahNum}:${i + 1}`, arr[i]);
      }
    }
  }
});

test('hadith01.json embedded Quranic citations in chapters, matn, and explanations match Rasm Uthmani V3.0 verbatim', () => {
  const cleanJoin = (verses: string[]) =>
    verses.join(' * ').replace(/\u06DE/g, '').replace(/(^|\s)([\u0621-\u064A\u0671])\u0651/g, '$1$2');
  const allRaw = Object.values(quranBySurah).map((v) => v.join(' * '));
  const allClean = Object.values(quranBySurah).map(cleanJoin);

  const matchesSurahStrict = (segment: string) => {
    const cleanSeg = segment.replace(/\u06DE/g, '').trim();
    return (
      allRaw.some((s) => s.includes(segment)) ||
      allClean.some((s) => s.includes(cleanSeg))
    );
  };

  for (const h of hadithData as Array<{ id: number; chapter: string; hadith: string; explanation?: string }>) {
    for (const field of [h.chapter, h.hadith]) {
      for (const match of field.matchAll(/﴿([^﴾]+)﴾/g)) {
        for (const part of match[1].split('*').map((s) => s.trim()).filter(Boolean)) {
          assert.ok(
            matchesSurahStrict(part),
            `Hadith #${h.id} ornate quote mismatch with V3.0 Mushaf: ${part}`
          );
        }
      }
    }

    const exp = h.explanation ?? '';
    assert.equal(
      exp.includes('﴿'),
      false,
      `Hadith #${h.id} explanation must use braced {quote} syntax for V3.0 styling`
    );
    for (const match of exp.matchAll(/\{([^}]+)\}/g)) {
      for (const part of match[1].split('*').map((s) => s.trim()).filter(Boolean)) {
        assert.ok(
          matchesSurahStrict(part),
          `Hadith #${h.id} explanation quote mismatch with V3.0 Mushaf: ${part}`
        );
      }
    }
  }
});

test('Hadith and Dua prose containers never apply Mushaf quran-text/quran-name font classes directly', () => {
  const pagesDir = path.resolve(process.cwd(), 'src/pages');
  const checks = [
    { file: 'Hadith.tsx', forbidden: /className="[^"]*\bquran-(?:text|name)\b[^"]*"[^>]*>\s*\{formatHadithContent/ },
    { file: 'Home.tsx', forbidden: /className="[^"]*\bquran-(?:text|name)\b[^"]*"[^>]*>\s*\{formatHadithContent\(dailyHadith/ },
    { file: 'Bookmarks.tsx', forbidden: /className="[^"]*\bquran-(?:text|name)\b[^"]*"[^>]*>\s*\{formatHadithContent\(h\.hadith/ },
    { file: 'QuranWird.tsx', forbidden: /className="[^"]*\bquran-(?:text|name)\b[^"]*"[^>]*>\s*"اللَّهُمَّ/ },
  ];

  for (const { file, forbidden } of checks) {
    const content = fs.readFileSync(path.join(pagesDir, file), 'utf8');
    assert.equal(forbidden.test(content), false, `${file} applies Mushaf font to non-Quran prose`);
  }
});


