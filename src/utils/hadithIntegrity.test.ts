import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

interface HadithEntry {
  id: number;
  book: string;
  chapter: string;
  hadith: string;
  reference: string;
}

interface DailyHadithEntry extends HadithEntry {
  explanation: string;
}

const hadithPath = path.resolve(process.cwd(), 'src/data/hadith/hadith01.json');
const dailyPath = path.resolve(process.cwd(), 'src/data/hadith/hadith_daily.json');

const hadiths: HadithEntry[] = JSON.parse(fs.readFileSync(hadithPath, 'utf8'));
const dailyHadiths: DailyHadithEntry[] = JSON.parse(fs.readFileSync(dailyPath, 'utf8'));

const VALID_REFERENCE_RE = /^(متفق عليه|صحيح البخاري \(\d+\)|صحيح مسلم \(\d+\))$/;

const normalizeForDuplicateCheck = (text: string) =>
  text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED«»"،.:؛؟!()[\]{}﴿﴾\-]/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();

test('hadith01.json has expected count and unique sequential IDs', () => {
  assert.equal(hadiths.length, 475);
  const ids = new Set(hadiths.map((h) => h.id));
  assert.equal(ids.size, hadiths.length);
});

test('all hadith references strictly follow Sahihayn citation rules', () => {
  for (const h of hadiths) {
    assert.match(
      h.reference,
      VALID_REFERENCE_RE,
      `Invalid reference on hadith #${h.id}: ${h.reference}`
    );
  }
});

test('hadith texts contain no Latin typos, truncation ellipses, or raw curly braces', () => {
  for (const h of hadiths) {
    assert.equal(h.hadith.includes('..'), false, `Ellipsis in hadith #${h.id}`);
    assert.equal(h.chapter.includes('..'), false, `Ellipsis in chapter #${h.id}`);
    assert.equal(/[a-zA-Z]/.test(h.hadith), false, `Latin char in hadith #${h.id}`);
    assert.equal(/[a-zA-Z]/.test(h.chapter), false, `Latin char in chapter #${h.id}`);
    assert.equal(/[{}]/.test(h.hadith), false, `Curly brace in hadith #${h.id}`);
    assert.equal(/[()]/.test(h.hadith), false, `Editorial parenthesis in hadith #${h.id}`);
  }
});

test('hadith01.json contains no duplicate matns across entries', () => {
  const seen = new Map<string, number>();
  for (const h of hadiths) {
    const quote = h.hadith.match(/«([^»]+)»/)?.[1] ?? h.hadith;
    const key = normalizeForDuplicateCheck(quote).slice(0, 45);
    assert.equal(
      seen.has(key),
      false,
      `Duplicate hadith detected: #${h.id} overlaps with #${seen.get(key)}`
    );
    seen.set(key, h.id);
  }
});

test('hadith_daily.json is 100% synced with hadith01.json and has non-empty explanations', () => {
  assert.equal(dailyHadiths.length, 134);
  const byId = new Map(hadiths.map((h) => [h.id, h]));

  for (const d of dailyHadiths) {
    const src = byId.get(d.id);
    assert.ok(src, `Daily hadith #${d.id} missing from hadith01.json`);
    assert.equal(d.book, src.book, `Book mismatch on daily #${d.id}`);
    assert.equal(d.chapter, src.chapter, `Chapter mismatch on daily #${d.id}`);
    assert.equal(d.hadith, src.hadith, `Text mismatch on daily #${d.id}`);
    assert.equal(d.reference, src.reference, `Reference mismatch on daily #${d.id}`);
    assert.ok(d.explanation && d.explanation.trim().length > 20, `Empty explanation on #${d.id}`);
    assert.equal(/[a-zA-Z]|\.\./.test(d.explanation), false, `Formatting issue in explanation #${d.id}`);
    assert.equal(/اليتم|للينا|جاملاً|لو كان بعده نبي|سيّدا شباب أهل الجنة|ينصر هذه الأمة بضعفائها|تملآن/.test(d.explanation), false, `Outdated explanation content on #${d.id}`);
  }
});
