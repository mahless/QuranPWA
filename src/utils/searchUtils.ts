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
  const queryWords = extractQueryWords(query);
  if (queryWords.length === 0) {
    return { queryWords, matches: [], totalCount: 0 };
  }

  const matches = verses
    .map((v) => ({
      ...v,
      score: getMultiWordScore(v.normalizedText, queryWords),
    }))
    .filter((v) => v.score > 0)
    .sort((a, b) => b.score - a.score);

  return {
    queryWords,
    matches,
    totalCount: matches.length,
  };
};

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
