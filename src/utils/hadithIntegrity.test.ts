import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const hadith01 = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'src/data/hadith/hadith01.json'), 'utf8')
) as Array<{
  id: number;
  book: string;
  chapter: string;
  hadith: string;
  reference: string;
  explanation?: string;
}>;

const hadithDaily = JSON.parse(
  fs.readFileSync(path.join(process.cwd(), 'src/data/hadith/hadith_daily.json'), 'utf8')
) as Array<{
  id: number;
  hadith: string;
  explanation: string;
}>;

test('all 475 hadiths exist sequentially with enriched 10-15 line Arabic explanations', () => {
  assert.equal(hadith01.length, 475);
  const seenIds = new Set<number>();
  let totalChars = 0;

  for (let i = 0; i < hadith01.length; i++) {
    const h = hadith01[i];
    assert.equal(h.id, i + 1, `Expected sequential id ${i + 1}, got ${h.id}`);
    assert.equal(seenIds.has(h.id), false, `Duplicate hadith id: ${h.id}`);
    seenIds.add(h.id);
    assert.ok(h.book && h.chapter && h.hadith && h.reference, `Missing core field for id ${h.id}`);
    assert.ok(h.explanation && h.explanation.trim().length >= 400, `Explanation too short for id ${h.id} (${h.explanation?.length})`);
    assert.ok(h.explanation.includes('\n\n'), `Expected 2-paragraph layout in id ${h.id}`);
    assert.equal(/سيتم إضافته|قيد الإعداد|غير متوفر حالياً|placeholder|TODO|من البدء للتداوي|وهذا خلق العظيم|وتوقيرهم/i.test(h.explanation), false, `Forbidden typo or placeholder text in id ${h.id}`);

    if (/الحديث القدسي/.test(h.explanation)) {
      assert.ok(
        /قال الله|يقول الله|عن ربه|فيما يرويه عن ربه|فيما يحكي عن ربه/.test(h.hadith),
        `Non-Qudsi hadith id ${h.id} was labeled الحديث القدسي`
      );
    }

    totalChars += h.explanation.length;
  }

  const avgChars = totalChars / hadith01.length;
  assert.ok(avgChars >= 450 && avgChars <= 620, `Expected 10-15 line average (450-620 chars), got ${avgChars.toFixed(1)}`);
});

test('all 134 daily hadiths keep exact explanation parity with hadith01', () => {
  assert.equal(hadithDaily.length, 134);
  const byId = new Map(hadith01.map((h) => [h.id, h]));

  for (const d of hadithDaily) {
    const match = byId.get(d.id);
    assert.ok(match, `Daily hadith id ${d.id} missing from hadith01`);
    assert.equal(match.hadith, d.hadith);
    assert.equal(match.explanation, d.explanation);
  }
});
