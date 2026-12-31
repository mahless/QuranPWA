import { getArabicMatchScore, normalizeArabic } from './arabicUtils';

export interface SearchableVerse {
  s: number;
  v: number;
  t: string;
  surahName: string;
  normalizedText: string;
}

export interface MatchedVerse extends SearchableVerse {
  score: number;
}

const UTHMANI_QUERY_VARIANTS: Array<[string, string]> = [
  ['رحمن', 'رحمان'],
  ['صلاه', 'صلواه'],
  ['زكاه', 'زكواه'],
  ['حياه', 'حيواه'],
  ['سموات', 'سماوات'],
  ['سلطن', 'سلطان'],
  ['مجراها', 'مجريها'],
];

const expandWordVariants = (word: string): string[] => {
  const candidates = new Set<string>([word]);
  if (word.startsWith('ال') && word.length > 2) {
    candidates.add(word.slice(2));
  } else {
    candidates.add('ال' + word);
  }

  for (const current of Array.from(candidates)) {
    for (const [imlaai, uthmani] of UTHMANI_QUERY_VARIANTS) {
      if (current.includes(imlaai)) {
        const mapped = current.replace(imlaai, uthmani);
        candidates.add(mapped);
        if (!mapped.startsWith('ال')) candidates.add('ال' + mapped);
      }
      if (current.includes(uthmani)) {
        const mapped = current.replace(uthmani, imlaai);
        candidates.add(mapped);
        if (!mapped.startsWith('ال')) candidates.add('ال' + mapped);
      }
    }
  }

  return Array.from(candidates);
};

/**
 * Checks if a normalized target text contains a query word,
 * supporting common Arabic prefix variants with/without "ال" and Uthmani spellings.
 */
export const flexibleIncludes = (normalizedTarget: string, word: string): boolean => {
  if (!word) return false;
  return expandWordVariants(word).some((candidate) => normalizedTarget.includes(candidate));
};

/**
 * Multi-word aware Arabic verse search scoring.
 * Requires every query word to match (directly or via ال prefix flexibility).
 */
export const getMultiWordScore = (normalizedTarget: string, queryWords: string[]): number => {
  if (queryWords.length === 0) return 0;

  for (const word of queryWords) {
    if (!flexibleIncludes(normalizedTarget, word)) return 0;
  }

  let totalScore = 0;
  const targetWords = normalizedTarget.split(' ');

  for (const word of queryWords) {
    if (targetWords.includes(word)) {
      totalScore += 100;
      continue;
    }
    if (targetWords.some((w) => w.startsWith(word))) {
      totalScore += 50;
      continue;
    }
    if (normalizedTarget.startsWith(word)) {
      totalScore += 40;
      continue;
    }
    if (normalizedTarget.includes(word)) {
      totalScore += 20;
      continue;
    }
    totalScore += 10;
  }

  return totalScore;
};

export const extractQueryWords = (query: string): string[] => {
  const normalized = normalizeArabic(query);
  return normalized.split(' ').filter((w) => w.length >= 2);
};

/**
 * Computes both matched verse items and exact totalCount using the same matching logic.
 */
export const searchVerses = (
  verses: SearchableVerse[],
  query: string
): { queryWords: string[]; matches: MatchedVerse[]; totalCount: number } => {
  const normalizedQuery = normalizeArabic(query);
  const queryWords = extractQueryWords(query);
  if (queryWords.length === 0) {
    return { queryWords, matches: [], totalCount: 0 };
  }

  const isMultiWord = queryWords.length >= 2;
  const matches = verses
    .map((v) => {
      const baseScore = getMultiWordScore(v.normalizedText, queryWords);
      if (baseScore <= 0) return null;
      // Boost verses that contain the exact contiguous phrase (e.g. "إن مع العسر يسرا")
      const phraseBonus = isMultiWord && v.normalizedText.includes(normalizedQuery) ? 200 : 0;
      return {
        ...v,
        score: baseScore + phraseBonus,
      };
    })
    .filter((v): v is MatchedVerse => v !== null)
    .sort((a, b) => b.score - a.score || a.s - b.s || a.v - b.v);

  return {
    queryWords,
    matches,
    totalCount: matches.length,
  };
};

export type SearchTab =
  | 'all'
  | 'verses'
  | 'hadiths'
  | 'rulings'
  | 'stories'
  | 'azkar'
  | 'ruqyah'
  | 'prophet'
  | 'tafsirs';

export interface SurahRefMeta {
  number: number;
  name: string;
  versesCount?: number;
}

export interface QuranReferenceMatch {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  label?: string;
}

/** Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits to Western digits (0-9). */
export const toWesternDigits = (value: string): string =>
  value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));

const FAMOUS_AYAH_ALIASES: Array<{
  aliases: string[];
  surahNumber: number;
  ayahNumber: number;
  label: string;
}> = [
  {
    aliases: ['ايه الكرسي', 'الكرسي'],
    surahNumber: 2,
    ayahNumber: 255,
    label: 'آية الكرسي',
  },
  {
    aliases: ['اواخر البقره', 'خواتيم البقره', 'اواخر سوره البقره', 'خواتيم سوره البقره'],
    surahNumber: 2,
    ayahNumber: 285,
    label: 'خواتيم سورة البقرة',
  },
  {
    aliases: ['ايه الدين'],
    surahNumber: 2,
    ayahNumber: 282,
    label: 'آية الدَّين',
  },
  {
    aliases: ['ايه النور'],
    surahNumber: 24,
    ayahNumber: 35,
    label: 'آية النور',
  },
];

/**
 * Parses direct Quran reference queries such as:
 * - "8:16", "٨:١٦", "2:255"
 * - "الأنفال 16", "سورة الكهف 10", "البقرة ٢٥٥"
 * - Famous aliases: "آية الكرسي", "خواتيم البقرة", "آية النور"
 */
export function parseQuranReferenceQuery(
  rawQuery: string,
  surahs: readonly SurahRefMeta[]
): QuranReferenceMatch | null {
  const cleaned = toWesternDigits(rawQuery).trim();
  if (!cleaned) return null;

  // 1. Famous named ayah aliases
  const norm = normalizeArabic(cleaned);
  for (const alias of FAMOUS_AYAH_ALIASES) {
    if (alias.aliases.includes(norm)) {
      const surah = surahs.find((s) => s.number === alias.surahNumber);
      if (surah) {
        return {
          surahNumber: surah.number,
          surahName: surah.name,
          ayahNumber: alias.ayahNumber,
          label: alias.label,
        };
      }
    }
  }

  // 2. Numeric reference: "8:16", "8 : 16", "8/16"
  const numericMatch = /^(\d{1,3})\s*[:/]\s*(\d{1,3})$/.exec(cleaned);
  if (numericMatch) {
    const surahNum = parseInt(numericMatch[1], 10);
    const ayahNum = parseInt(numericMatch[2], 10);
    const surah = surahs.find((s) => s.number === surahNum);
    if (!surah) return null;
    const maxAyah = surah.versesCount ?? 286;
    if (ayahNum < 1 || ayahNum > maxAyah) return null;
    return {
      surahNumber: surah.number,
      surahName: surah.name,
      ayahNumber: ayahNum,
    };
  }

  // 3. Named surah + ayah number: "الأنفال 16", "سورة الانفال آية 16"
  const namedMatch = /^(.*?)\s+(?:ايه|آية|آيه|اية)?\s*(\d{1,3})$/.exec(cleaned);
  if (namedMatch) {
    const rawName = namedMatch[1]
      .replace(/^سورة\s+/u, '')
      .replace(/^سوره\s+/u, '')
      .trim();
    const ayahNum = parseInt(namedMatch[2], 10);
    const normName = normalizeArabic(rawName);
    if (normName.length >= 2 && ayahNum >= 1) {
      const bareName = normName.startsWith('ال') ? normName.slice(2) : normName;
      const surah = surahs.find((s) => {
        const sNorm = normalizeArabic(s.name);
        const sBare = sNorm.startsWith('ال') ? sNorm.slice(2) : sNorm;
        return sNorm === normName || sBare === bareName;
      });
      if (surah) {
        const maxAyah = surah.versesCount ?? 286;
        if (ayahNum <= maxAyah) {
          return {
            surahNumber: surah.number,
            surahName: surah.name,
            ayahNumber: ayahNum,
          };
        }
      }
    }
  }

  return null;
}

export interface HighlightToken {
  text: string;
  highlighted: boolean;
}

/**
 * Splits Quranic text into whitespace-delimited tokens while marking whole matching words
 * for subtle highlighting. Splitting strictly on spaces preserves Arabic ligatures,
 * connected shaping, diacritics, and KFGQPC V3.0 glyph rendering intact.
 */
export function splitQuranTextWithHighlights(
  text: string,
  queryWords: readonly string[]
): HighlightToken[] {
  if (!text) return [];
  const validWords = queryWords.filter((w) => w.length >= 2);
  if (validWords.length === 0) {
    return [{ text, highlighted: false }];
  }

  const parts = text.split(/(\s+)/);
  const rawTokens: HighlightToken[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (/^\s+$/.test(part)) {
      rawTokens.push({ text: part, highlighted: false });
      continue;
    }
    const normalizedWord = normalizeArabic(part);
    const isHit =
      normalizedWord.length > 0 &&
      validWords.some((qWord) => flexibleIncludes(normalizedWord, qWord));
    rawTokens.push({ text: part, highlighted: isHit });
  }

  // Merge adjacent non-highlighted tokens to keep DOM minimal and shaping optimal
  const merged: HighlightToken[] = [];
  for (const tok of rawTokens) {
    const prev = merged[merged.length - 1];
    if (prev && !prev.highlighted && !tok.highlighted) {
      prev.text += tok.text;
    } else {
      merged.push({ ...tok });
    }
  }
  return merged;
}

export function addRecentSearch(
  existing: readonly string[],
  rawQuery: string,
  maxItems = 6
): string[] {
  const trimmed = rawQuery.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) return [...existing];
  const normNew = normalizeArabic(trimmed);
  const filtered = existing.filter((item) => normalizeArabic(item) !== normNew);
  return [trimmed, ...filtered].slice(0, maxItems);
}

export function removeRecentSearch(existing: readonly string[], target: string): string[] {
  const normTarget = normalizeArabic(target);
  return existing.filter((item) => normalizeArabic(item) !== normTarget);
}

export interface GlobalSearchInput {
  query: string;
  surahs: Array<{ number: number; name: string }>;
  stories: Array<{ id: string; title: string; summary: string }>;
  rulings: Array<{ id: string; title: string; summary: string }>;
  hadiths: Array<{ id: number; book: string; chapter: string; hadith: string; reference: string }>;
  ruqyah: Array<{ id: string; title: string; type: string; text: string; source: string }>;
  azkar: Record<string, Array<{ id: number; title: string; text: string; isVerse?: boolean }>>;
  prophetSections: Array<{ id: string; title: string; topics: Array<{ title: string; content: string }> }>;
  tafsirs: Array<{ surah: string; surah_number?: number; ayah_number: number; text: string; explanation: string }>;
}

export function searchGlobalContent(input: GlobalSearchInput) {
  const query = input.query.trim();
  if (query.length <= 1) {
    return {
      surahs: [],
      stories: [],
      rulings: [],
      hadiths: [],
      ruqyah: [],
      azkar: [],
      prophet: [],
      tafsirs: [],
      hasResults: false,
    };
  }

  const surahs = input.surahs
    .map((s) => ({ ...s, score: getArabicMatchScore(s.name, query) }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  const stories = input.stories
    .map((s) => ({
      ...s,
      score: Math.max(
        getArabicMatchScore(s.title, query) * 2,
        getArabicMatchScore(s.summary, query)
      ),
    }))
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  const rulings = input.rulings
    .map((r) => ({
      ...r,
      score: Math.max(
        getArabicMatchScore(r.title, query) * 2,
        getArabicMatchScore(r.summary, query)
      ),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  const hadiths = input.hadiths
    .map((h) => ({
      ...h,
      score: Math.max(
        getArabicMatchScore(h.chapter, query) * 2,
        getArabicMatchScore(h.hadith, query),
        getArabicMatchScore(h.reference, query)
      ),
    }))
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 15);

  const ruqyah = input.ruqyah
    .map((item) => ({
      ...item,
      score: Math.max(
        getArabicMatchScore(item.title, query) * 2,
        getArabicMatchScore(item.text, query),
        getArabicMatchScore(item.source, query)
      ),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  const azkar = Object.entries(input.azkar)
    .flatMap(([categoryId, items]) =>
      items
        .map((item) => ({
          ...item,
          categoryId,
          score: Math.max(
            getArabicMatchScore(item.title, query) * 2,
            getArabicMatchScore(item.text, query)
          ),
        }))
        .filter((item) => item.score > 0)
    )
    .sort((a, b) => b.score - a.score);

  let prophetTopicOffset = 0;
  const prophet = input.prophetSections
    .flatMap((section) => {
      const sectionStart = prophetTopicOffset;
      prophetTopicOffset += section.topics.length;
      return section.topics
        .map((topic, localIndex) => ({
          ...topic,
          globalIndex: sectionStart + localIndex,
          score: Math.max(
            getArabicMatchScore(topic.title, query) * 2,
            getArabicMatchScore(topic.content, query)
          ),
        }))
        .filter((topic) => topic.score > 0);
    })
    .sort((a, b) => b.score - a.score);

  const tafsirs = input.tafsirs
    .map((t, originalIndex) => ({
      ...t,
      originalIndex,
      score: Math.max(
        getArabicMatchScore(t.text, query) * 2,
        getArabicMatchScore(t.explanation, query)
      ),
    }))
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  const hasResults =
    surahs.length > 0 ||
    stories.length > 0 ||
    rulings.length > 0 ||
    hadiths.length > 0 ||
    ruqyah.length > 0 ||
    azkar.length > 0 ||
    prophet.length > 0 ||
    tafsirs.length > 0;

  return {
    surahs,
    stories,
    rulings,
    hadiths,
    ruqyah,
    azkar,
    prophet,
    tafsirs,
    hasResults,
  };
}

export type GlobalSearchResults = ReturnType<typeof searchGlobalContent>;

export function getSearchCategoryCounts(
  globalResults: GlobalSearchResults,
  verseCount: number,
  hasReferenceMatch: boolean
): Record<SearchTab, number> {
  const versesAndSurahs = verseCount + globalResults.surahs.length + (hasReferenceMatch ? 1 : 0);
  const all =
    versesAndSurahs +
    globalResults.hadiths.length +
    globalResults.rulings.length +
    globalResults.stories.length +
    globalResults.azkar.length +
    globalResults.ruqyah.length +
    globalResults.prophet.length +
    globalResults.tafsirs.length;

  return {
    all,
    verses: versesAndSurahs,
    hadiths: globalResults.hadiths.length,
    rulings: globalResults.rulings.length,
    stories: globalResults.stories.length,
    azkar: globalResults.azkar.length,
    ruqyah: globalResults.ruqyah.length,
    prophet: globalResults.prophet.length,
    tafsirs: globalResults.tafsirs.length,
  };
}
