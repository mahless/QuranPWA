import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../data/surahs.json';
import juzMapping from '../data/juz_mapping.json';
import hizbMapping from '../data/hizb_mapping.json';
import {
  getGlobalVerseIndex,
  getNextWirdRange,
  WIRD_PORTION_OPTIONS,
  getWirdPortionOption,
  isWirdCompletedToday,
} from './wirdUtils';

test('juz_mapping and hizb_mapping strictly follow Medina Mushaf boundaries and embedded Rub el Hizb marks', () => {
  assert.equal(juzMapping.length, 30);
  assert.equal(hizbMapping.length, 240);

  // Collect all embedded \u06DE (۞) and \u06E9 (۩) marks from the 114 surah files
  const embeddedRubSet = new Set<string>();
  const embeddedSajdahSet = new Set<string>();

  for (const meta of surahsData) {
    const filePath = path.resolve(process.cwd(), 'src/data/quran', `surah_${meta.number}.json`);
    const surahJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    for (let v = 1; v <= meta.versesCount; v++) {
      const txt: string = surahJson.verse[`verse_${v}`];
      if (txt.includes('\u06DE')) embeddedRubSet.add(`${meta.number}:${v}`);
      if (txt.includes('\u06E9')) embeddedSajdahSet.add(`${meta.number}:${v}`);
    }
  }

  assert.equal(embeddedSajdahSet.size, 15, 'Expected 15 Sajdah verses in Hafs Medina Mushaf');
  assert.equal(embeddedRubSet.size, 199, 'Expected 199 mid-surah ۞ marks in KFGQPC V2.2 text');

  let prevGlobal = 0;
  const hizbCoordSet = new Set<string>();

  for (let i = 0; i < hizbMapping.length; i++) {
    const entry = hizbMapping[i];
    const expectedJuz = Math.floor(i / 8) + 1;
    const expectedHizb = Math.floor(i / 4) + 1;
    const expectedQuarter = (i % 4) + 1;

    assert.equal(entry.juz, expectedJuz, `Invalid juz at index ${i}`);
    assert.equal(entry.hizb, expectedHizb, `Invalid hizb at index ${i}`);
    assert.equal(entry.quarter, expectedQuarter, `Invalid quarter at index ${i}`);

    const surahMeta = surahsData.find((s) => s.number === entry.surah);
    assert.ok(surahMeta, `Unknown surah ${entry.surah} at index ${i}`);
    assert.ok(
      entry.ayah >= 1 && entry.ayah <= surahMeta.versesCount,
      `Out-of-range ayah ${entry.surah}:${entry.ayah} at index ${i}`
    );

    const globalIdx = getGlobalVerseIndex(entry.surah, entry.ayah);
    assert.ok(
      globalIdx > prevGlobal,
      `Non-monotonic quarter at index ${i}: ${entry.surah}:${entry.ayah} (${globalIdx} <= ${prevGlobal})`
    );
    prevGlobal = globalIdx;

    const key = `${entry.surah}:${entry.ayah}`;
    hizbCoordSet.add(key);

    // Every quarter not at ayah 1 must carry an embedded ۞ mark in the Quran text
    if (entry.ayah > 1) {
      assert.equal(
        embeddedRubSet.has(key),
        true,
        `Quarter ${key} missing embedded ۞ mark in surah data`
      );
    }
  }

  // Every embedded ۞ mark must appear in hizb_mapping.json
  for (const key of embeddedRubSet) {
    assert.equal(
      hizbCoordSet.has(key),
      true,
      `Embedded ۞ mark at ${key} missing from hizb_mapping.json`
    );
  }

  // Every Juz boundary in juz_mapping.json must match odd hizb quarter 1
  for (let i = 0; i < juzMapping.length; i++) {
    const j = juzMapping[i];
    assert.equal(j.juz, i + 1);
    const matchingHizb = hizbMapping.find(
      (h) => h.hizb === i * 2 + 1 && h.quarter === 1
    );
    assert.ok(matchingHizb);
    assert.equal(matchingHizb.surah, j.surah);
    assert.equal(matchingHizb.ayah, j.ayah);
    assert.equal(matchingHizb.juz, j.juz);
  }

  // Explicitly verify Medina Mushaf Quarter 239 (Hizb 60 Q3) begins at 94:1 (Al-Sharh)
  assert.deepEqual(hizbMapping[238], { juz: 30, hizb: 60, quarter: 3, surah: 94, ayah: 1 });

  // Verify every surah_*.json internal juz range matches juz_mapping.json
  for (const meta of surahsData) {
    const filePath = path.resolve(process.cwd(), 'src/data/quran', `surah_${meta.number}.json`);
    const surahJson = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const expectedJuzRanges: Array<{ index: string; start: string; end: string }> = [];
    for (let i = 0; i < juzMapping.length; i++) {
      const jStart = juzMapping[i];
      const jEnd = i + 1 < juzMapping.length ? juzMapping[i + 1] : { surah: 115, ayah: 1 };
      const startsBeforeEnd = meta.number < jEnd.surah || (meta.number === jEnd.surah && 1 < jEnd.ayah);
      const endsAfterStart =
        meta.number > jStart.surah || (meta.number === jStart.surah && meta.versesCount >= jStart.ayah);
      if (startsBeforeEnd && endsAfterStart) {
        const startAyah = meta.number === jStart.surah ? jStart.ayah : 1;
        const endAyah = meta.number === jEnd.surah ? jEnd.ayah - 1 : meta.versesCount;
        expectedJuzRanges.push({
          index: String(jStart.juz).padStart(2, '0'),
          start: `verse_${startAyah}`,
          end: `verse_${endAyah}`,
        });
      }
    }
    const actualJuzRanges = (surahJson.juz || []).map((entry: any) => ({
      index: entry.index,
      start: entry.verse.start,
      end: entry.verse.end,
    }));
    assert.deepEqual(
      actualJuzRanges,
      expectedJuzRanges,
      `Surah ${meta.number} internal juz metadata mismatch`
    );
  }
});

test('getNextWirdRange progresses cleanly through fixed Juz and Hizb boundaries', () => {
  // Quarter before 38:21 (Hizb 46 Q1 ends at 38:20)
  const range = getNextWirdRange({ surah: 37, ayah: 144 }, { mode: 'juz', value: 1, startDate: '2026-12-01' });
  assert.deepEqual(range, { startSurah: 37, startAyah: 145, endSurah: 38, endAyah: 20 });

  // Crossing Juz 30 Hizb 60 Q2 -> Q3 (90:1 .. 93:11 -> next starts at 94:1 Al-Sharh)
  const rangeAmma = getNextWirdRange({ surah: 89, ayah: 30 }, { mode: 'juz', value: 1, startDate: '2026-12-01' });
  assert.deepEqual(rangeAmma, { startSurah: 90, startAyah: 1, endSurah: 93, endAyah: 11 });

  // Half Hizb (value: 2 = 2 quarters = 1/2 Hizb = Hizb 1 Q1+Q2 -> ends at 2:43)
  const halfHizbRange = getNextWirdRange({ surah: 1, ayah: 0 }, { mode: 'juz', value: 2, startDate: '2026-12-01' });
  assert.deepEqual(halfHizbRange, { startSurah: 1, startAyah: 1, endSurah: 2, endAyah: 43 });
});

test('WIRD_PORTION_OPTIONS exposes the 4 required portions and khatmah durations', () => {
  assert.deepEqual(
    WIRD_PORTION_OPTIONS.map((o) => ({ label: o.label, value: o.value })),
    [
      { label: 'ربع حزب', value: 1 },
      { label: 'نصف حزب', value: 2 },
      { label: 'حزب', value: 4 },
      { label: 'جزء كامل', value: 8 },
    ]
  );

  const halfHizb = getWirdPortionOption(2);
  assert.equal(halfHizb.khatmahDurationText, '٤ شهور للختمة كاملة');

  // Legacy value 6 normalizes cleanly to value 4 ("حزب")
  assert.equal(getWirdPortionOption(6).value, 4);
});

test('isWirdCompletedToday returns true only when completed today with >= 1 verse read', () => {
  const todayNoon = new Date(2026, 11, 5, 12, 0, 0);
  const sameDayMorning = new Date(2026, 11, 5, 6, 30, 0).toISOString();
  const yesterdayLate = new Date(2026, 11, 4, 23, 59, 0).toISOString();

  assert.equal(isWirdCompletedToday(null, 0, todayNoon), false);
  assert.equal(isWirdCompletedToday(sameDayMorning, 0, todayNoon), false);
  assert.equal(isWirdCompletedToday(yesterdayLate, 148, todayNoon), false);
  assert.equal(isWirdCompletedToday('invalid-date', 148, todayNoon), false);
  assert.equal(isWirdCompletedToday(sameDayMorning, 20, todayNoon), true);
});

