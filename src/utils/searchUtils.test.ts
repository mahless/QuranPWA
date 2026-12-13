import test from 'node:test';
import assert from 'node:assert/strict';
import surahsData from '../data/surahs.json';
import storiesData from '../data/stories.json';
import rulingsData from '../data/rulings.json';
import hadithData from '../data/hadith/hadith01.json';
import ruqyahData from '../data/ruqyah.json';
import azkarData from '../data/azkar.json';
import prophetData from '../data/prophet_muhammad.json';
import staticTafsirsData from '../data/static_tafsirs.json';
import versesData from '../data/verses_search.json';
import { getLocalDateKey, normalizeArabic } from './arabicUtils';
import { flexibleIncludes, searchGlobalContent, searchVerses } from './searchUtils';

test('getLocalDateKey produces zero-padded local YYYY-MM-DD', () => {
  const sample = new Date(2026, 0, 5, 23, 59, 59); // Jan 5, 2026 local
  assert.equal(getLocalDateKey(sample), '2026-01-05');
});

test('searchVerses keeps totalCount strictly equal to matches.length even for ال-prefix flexible queries', () => {
  const preNormalized = (versesData as any[])
    .filter((v) => v.v > 0)
    .map((v) => ({
      ...v,
      surahName: `سورة ${v.s}`,
      normalizedText: normalizeArabic(v.t),
    }));

  // "رحمن" and "عالمين" match verses containing "ٱلرَّحْمَٰنِ" / "ٱلْعَٰلَمِينَ" via flexibleIncludes
  assert.equal(flexibleIncludes(normalizeArabic('ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'), normalizeArabic('رحمن')), true);
  assert.equal(flexibleIncludes(normalizeArabic('رَبِّ ٱلْعَٰلَمِينَ'), normalizeArabic('عالمين')), true);

  const res = searchVerses(preNormalized, 'رحمن');
  assert.ok(res.matches.length > 30, `Expected >30 flexible matches for رحمن, got ${res.matches.length}`);
  assert.equal(res.totalCount, res.matches.length);

  const musaRes = searchVerses(preNormalized, 'موسى');
  assert.ok(musaRes.matches.length >= 130, `Expected >=130 matches for موسى, got ${musaRes.matches.length}`);

  const tawrahRes = searchVerses(preNormalized, 'التوراة');
  assert.equal(tawrahRes.matches.length, 16, `Expected 16 ayahs for التوراة, got ${tawrahRes.matches.length}`);

  const majrehaYaa = searchVerses(preNormalized, 'مجرىها');
  const majrehaAlif = searchVerses(preNormalized, 'مجراها');
  assert.ok(majrehaYaa.matches.some((m) => m.s === 11 && m.v === 41));
  assert.ok(majrehaAlif.matches.some((m) => m.s === 11 && m.v === 41));
});

test('searchGlobalContent returns rulings, hadiths, and ruqyah and tracks deep-link indexes', () => {
  const rulingHit = searchGlobalContent({
    query: 'المواريث',
    surahs: surahsData as any[],
    stories: storiesData as any[],
    rulings: rulingsData as any[],
    hadiths: hadithData as any[],
    ruqyah: ruqyahData as any[],
    azkar: azkarData as any,
    prophetSections: prophetData.sections as any[],
    tafsirs: staticTafsirsData as any[],
  });

  assert.equal(rulingHit.hasResults, true);
  assert.ok(rulingHit.rulings.some((r) => r.id === 'inheritance'));

  const hadithHit = searchGlobalContent({
    query: 'حديث جبريل',
    surahs: surahsData as any[],
    stories: storiesData as any[],
    rulings: rulingsData as any[],
    hadiths: hadithData as any[],
    ruqyah: ruqyahData as any[],
    azkar: azkarData as any,
    prophetSections: prophetData.sections as any[],
    tafsirs: staticTafsirsData as any[],
  });

  assert.equal(hadithHit.hasResults, true);
  assert.ok(hadithHit.hadiths.some((h) => h.id === 1));

  const ruqyahHit = searchGlobalContent({
    query: 'أعوذ بكلمات الله التامات',
    surahs: surahsData as any[],
    stories: storiesData as any[],
    rulings: rulingsData as any[],
    hadiths: hadithData as any[],
    ruqyah: ruqyahData as any[],
    azkar: azkarData as any,
    prophetSections: prophetData.sections as any[],
    tafsirs: staticTafsirsData as any[],
  });

  assert.equal(ruqyahHit.hasResults, true);
  assert.ok(ruqyahHit.ruqyah.length > 0);

  const prophetHit = searchGlobalContent({
    query: 'بدر',
    surahs: surahsData as any[],
    stories: storiesData as any[],
    rulings: rulingsData as any[],
    hadiths: hadithData as any[],
    ruqyah: ruqyahData as any[],
    azkar: azkarData as any,
    prophetSections: prophetData.sections as any[],
    tafsirs: staticTafsirsData as any[],
  });
  assert.ok(prophetHit.prophet.every((p) => Number.isInteger(p.globalIndex) && p.globalIndex >= 0));

  const tafsirHit = searchGlobalContent({
    query: 'العسر',
    surahs: surahsData as any[],
    stories: storiesData as any[],
    rulings: rulingsData as any[],
    hadiths: hadithData as any[],
    ruqyah: ruqyahData as any[],
    azkar: azkarData as any,
    prophetSections: prophetData.sections as any[],
    tafsirs: staticTafsirsData as any[],
  });
  assert.ok(tafsirHit.tafsirs.every((t) => Number.isInteger(t.originalIndex) && t.originalIndex >= 0));
});
