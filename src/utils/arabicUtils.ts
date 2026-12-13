/**
 * Normalizes Arabic text for smarter searching.
 * Handles Alef variations, Teh Marbuta, Heh, removes diacritics (Tashkeel),
 * and removes Quranic-specific Unicode marks (stop signs, superscript alef, etc.).
 */
export const normalizeArabic = (text: string): string => {
  if (!text) return '';

  return text
    .toLowerCase()
    // Remove BOM
    .replace(/\uFEFF/g, '')
    // Remove standard & extended KFGQPC V3.0 diacritics/tashkeel (U+064B - U+065F, U+08F0 - U+08F2)
    .replace(/[\u064B-\u065F\u08F0-\u08F2]/g, '')
    // Remove Quranic annotation signs (U+06D6 - U+06ED): stop marks, sajdah, V2.2 sukun ۡ, etc.
    .replace(/[\u06D6-\u06ED]/g, '')
    // Remove tatweel (kashida)
    .replace(/\u0640/g, '')
    // Word-final Alif Maksura carrying superscript Alef (e.g. مُوسَىٰ، عَلَىٰ، إِلَىٰ) represents bare ى
    .replace(/\u0649\u0670(?=\s|$)/g, '\u0649')
    // Mid-word Alif Maksura carrying superscript Alef (e.g. التَّوْرَىٰةَ، مَجْرٜىٰهَا) represents ا
    .replace(/\u0649\u0670/g, 'ا')
    // Convert remaining superscript alef (U+0670) to regular alef — it represents a real letter in Quranic text
    .replace(/\u0670/g, 'ا')
    // Normalize Alef Wasla (ٱ U+0671) to bare Alef (ا)
    .replace(/\u0671/g, 'ا')
    // Normalize Alef variations (أ, إ, آ) to bare Alef (ا)
    .replace(/[أإآ]/g, 'ا')
    // Normalize Teh Marbuta (ة) to Heh (ه)
    .replace(/ة/g, 'ه')
    // Normalize Yaa (ي) and Alef Maksura (ى) to bare Yaa (ي)
    .replace(/[يى]/g, 'ي')
    // Remove extra spaces
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Removes only diacritics (Tashkeel) from Arabic text while keeping letters as is.
 */
export const removeTashkeel = (text: string): string => {
  if (!text) return '';
  return text.replace(/[\u064B-\u065F\u08F0-\u08F2]/g, '');
};

/**
 * Formats Quranic text for display with official KFGQPC Hafs V3.0 font:
 * strips BOM and legacy mid-verse sequential-tanween U+06E2 unless followed by Baa (ب),
 * while preserving genuine end-of-ayah Iqlab (e.g. أَحَدُۢ) and native standard Kaf (ك).
 */
export const formatQuranText = (text: string): string => {
  if (!text) return '';

  let formatted = text.replace(/\uFEFF/g, '');

  formatted = formatted.replace(/\u06E2/g, (match, offset, originalString) => {
    // Look ahead to find the next base Arabic letter
    let nextIndex = -1;
    let nextLetter = '';
    for (let i = offset + 1; i < originalString.length; i++) {
      const char = originalString[i];
      if (/[\u0621-\u064A\u0671]/.test(char)) {
        nextIndex = i;
        nextLetter = char;
        break;
      }
    }

    // Preserve end-of-ayah Iqlab (KFGQPC V2.2 encodes U+06E2 at ayah end only when next ayah/Basmalah begins with ب)
    if (nextIndex === -1) {
      return match;
    }

    // Keep Iqlab small high meem when immediately followed by Baa (ب)
    if (nextLetter === '\u0628') {
      return match;
    }

    // Handle Fathatan/Fatha + trailing silent Alif/Alif Maksura before Baa (e.g. لَنَسۡفَعَۢا بِٱلنَّاصِيَةِ)
    const prevChar = offset > 0 ? originalString[offset - 1] : '';
    if (
      (prevChar === '\u064B' || prevChar === '\u064E' || prevChar === '\u08F0') &&
      (nextLetter === '\u0627' || nextLetter === '\u0649') &&
      (nextIndex + 1 >= originalString.length || /[\s\u06D6-\u06DB]/.test(originalString[nextIndex + 1]))
    ) {
      for (let j = nextIndex + 1; j < originalString.length; j++) {
        const followingChar = originalString[j];
        if (/[\u0621-\u064A\u0671]/.test(followingChar)) {
          if (followingChar === '\u0628') {
            return match;
          }
          break;
        }
      }
    }

    // Remove legacy mid-verse sequential-tanween U+06E2 before non-Baa letters
    return '';
  });

  return formatted;
};

export interface QuranTextSegment {
  type: 'text' | 'stop';
  value: string;
}

/**
 * Formats Quranic text and splits out space-preceded stop marks (\u06D6-\u06DB and Saktah \u06DC)
 * so UI components can add clean horizontal breathing room without detaching word-internal \u06DC (e.g. وَيَبْصُۜطُ).
 */
export const splitQuranTextByStopMarks = (text: string): QuranTextSegment[] => {
  const formatted = formatQuranText(text);
  if (!formatted) return [];

  const parts = formatted.split(/ ([\u06D6-\u06DC])/g);
  const segments: QuranTextSegment[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (i % 2 === 1) {
      segments.push({ type: 'stop', value: part });
    } else {
      segments.push({ type: 'text', value: part });
    }
  }

  return segments;
};

/**
 * Returns Quranic text as an HTML string with stop marks wrapped in spans for CSS styling.
 */
export const formatQuranTextAsHtml = (text: string): string => {
  let formatted = formatQuranText(text);
  // Wrap space-preceded stop marks (\u06D6 to \u06DC) using Word Joiner + NBSP to keep spacing clean without wrapping alone.
  formatted = formatted.replace(/ ([\u06D6-\u06DC])/g, '\u2060<span class="quran-stop-mark">\u00A0$1</span>');
  return formatted;
};

export const getLocalDateKey = (date: Date = new Date()): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getLocalDayIndex = (date: Date = new Date()): number =>
  Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);

const createMulberry32 = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const getShuffledCyclePool = (stories: any[], cycle: number, countToPick: number): any[] => {
  const pool = [...stories];
  const rng = createMulberry32(Math.imul(cycle + 1, 0x9E3779B1) ^ 0x85EBCA6B);

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Ensure the first chunk of a new cycle never overlaps with the last chunk of the previous cycle
  const chunksPerCycle = Math.floor(pool.length / countToPick);
  if (pool.length >= countToPick * 2 && chunksPerCycle > 0) {
    const prevPool = [...stories];
    const prevRng = createMulberry32(Math.imul(cycle, 0x9E3779B1) ^ 0x85EBCA6B);
    for (let i = prevPool.length - 1; i > 0; i--) {
      const j = Math.floor(prevRng() * (i + 1));
      [prevPool[i], prevPool[j]] = [prevPool[j], prevPool[i]];
    }
    const prevStart = (chunksPerCycle - 1) * countToPick;
    const prevLastIds = new Set(
      prevPool.slice(prevStart, prevStart + countToPick).map((s) => s.id ?? s.title)
    );

    let swapCandidate = countToPick;
    for (let i = 0; i < countToPick; i++) {
      const key = pool[i]?.id ?? pool[i]?.title;
      if (prevLastIds.has(key)) {
        while (
          swapCandidate < pool.length &&
          prevLastIds.has(pool[swapCandidate]?.id ?? pool[swapCandidate]?.title)
        ) {
          swapCandidate++;
        }
        if (swapCandidate < pool.length) {
          [pool[i], pool[swapCandidate]] = [pool[swapCandidate], pool[i]];
          swapCandidate++;
        }
      }
    }
  }

  return pool;
};

/**
 * Returns a deterministic set of 3 stories that rotates daily across all stories
 * without repeating stories on consecutive days.
 */
export const getDailyFeaturedStories = (stories: any[], date: Date = new Date()) => {
  if (!stories || stories.length === 0) return [];
  const countToPick = 3;
  if (stories.length <= countToPick) return stories.slice(0, countToPick);

  const chunksPerCycle = Math.floor(stories.length / countToPick);
  const dayIndex = getLocalDayIndex(date);
  const cycle = Math.floor(dayIndex / chunksPerCycle);
  const slotInCycle = ((dayIndex % chunksPerCycle) + chunksPerCycle) % chunksPerCycle;

  const shuffledPool = getShuffledCyclePool(stories, cycle, countToPick);
  const start = slotInCycle * countToPick;
  return shuffledPool.slice(start, start + countToPick);
};

/**
 * Returns a deterministic daily verse based on the current date.
 */
export const getDailyVerse = (surahs: any[]) => {
  if (!surahs || surahs.length === 0) return null;

  const today = new Date();
  const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();

  // Use seed to pick a surah
  const surahIndex = seed % surahs.length;
  const surah = surahs[surahIndex];

  // Use seed to pick a verse within that surah
  const verseCount = surah.versesCount || 7; // Default to 7 if not found
  const verseNumber = (seed % verseCount) + 1;

  return {
    surahNumber: surah.number,
    surahName: surah.name,
    verseNumber
  };
};

/**
 * Checks if a search query matches a target text after normalization.
 */
export const arabicIncludes = (target: string, query: string): boolean => {
  const normalizedTarget = normalizeArabic(target);
  const normalizedQuery = normalizeArabic(query);
  return normalizedTarget.includes(normalizedQuery);
};

/**
 * Calculates a match score for sorting search results.
 * Higher score means better match.
 */
export const getArabicMatchScore = (target: string, query: string): number => {
  if (!target || !query) return 0;

  const normalizedTarget = normalizeArabic(target);
  const normalizedQuery = normalizeArabic(query);

  if (!normalizedTarget.includes(normalizedQuery)) return 0;

  // 1. Exact match
  if (normalizedTarget === normalizedQuery) return 100;

  // 2. Starts with query
  if (normalizedTarget.startsWith(normalizedQuery)) return 50;

  // 3. Word boundary exact match (e.g., searching "نور" in "سورة النور")
  const words = normalizedTarget.split(' ');
  if (words.includes(normalizedQuery)) return 30;

  // 4. Word boundary starts with
  if (words.some(w => w.startsWith(normalizedQuery))) return 20;

  // 5. General contains
  return 10;
};

/**
 * Returns a deterministic daily verse from a list, rotating through them incrementally.
 */
export const getDailyRotatedStaticVerse = (verses: any[], date: Date = new Date()) => {
  if (!verses || verses.length === 0) return null;

  const startDayIndex = Math.floor(Date.UTC(2024, 2, 1) / 86_400_000);
  const daysSinceStart = getLocalDayIndex(date) - startDayIndex;

  // Cycle through verses without skipping
  const index = ((daysSinceStart % verses.length) + verses.length) % verses.length;
  return verses[index];
};

/**
 * Resolves the accurate surah name for a selected verse (handles multi-surah Wird spans).
 */
export const resolveVerseSurahName = (
  surahs: Array<{ number: number; name: string }>,
  surahId?: number | null,
  fallbackName: string = ''
): string => {
  if (surahId != null) {
    const matched = surahs.find((s) => s.number === surahId);
    if (matched?.name) return matched.name;
  }
  return fallbackName;
};

export const JUZ_WORDS: Record<number, string> = {
  1: 'الْأَوَّلُ', 2: 'الثَّانِي', 3: 'الثَّالِثُ',
  4: 'الرَّابِعُ', 5: 'الْخَامِسُ', 6: 'السَّادِسُ',
  7: 'السَّابِعُ', 8: 'الثَّامِنُ', 9: 'التَّاسِعُ',
  10: 'الْعَاشِرُ', 11: 'الْحَادِي عَشَرَ', 12: 'الثَّانِي عَشَرَ',
  13: 'الثَّالِثَ عَشَرَ', 14: 'الرَّابِعَ عَشَرَ', 15: 'الْخَامِسَ عَشَرَ',
  16: 'السَّادِسَ عَشَرَ', 17: 'السَّابِعَ عَشَرَ', 18: 'الثَّامِنَ عَشَرَ',
  19: 'التَّاسِعَ عَشَرَ', 20: 'الْعِشْرُونَ', 21: 'الْحَادِي وَالْعِشْرُونَ',
  22: 'الثَّانِي وَالْعِشْرُونَ', 23: 'الثَّالِثُ وَالْعِشْرُونَ', 24: 'الرَّابِعُ وَالْعِشْرُونَ',
  25: 'الْخَامِسُ وَالْعِشْرُونَ', 26: 'السَّادِسُ وَالْعِشْرُونَ', 27: 'السَّابِعُ وَالْعِشْرُونَ',
  28: 'الثَّامِنُ وَالْعِشْرُونَ', 29: 'التَّاسِعُ وَالْعِشْرُونَ', 30: 'الثَّلَاثُونَ',
};

export const formatJuzLabel = (juzNumber?: number | null): string => {
  if (!juzNumber) return '';
  return `الجُزءُ ${JUZ_WORDS[juzNumber] ?? juzNumber}`;
};

/**
 * Checks whether an ayah number falls inside a range string such as:
 * "48", "30-39", "21, 40", or "25-36, 90-94".
 */
export const isAyahInVerseRanges = (ayahNumber: number, rangeStr: string | null): boolean => {
  if (!rangeStr || !rangeStr.trim()) return true;

  const segments = rangeStr
    .split(/[,،]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  for (const segment of segments) {
    const parts = segment.split('-').map((p) => p.trim());
    const start = parseInt(parts[0], 10);
    if (Number.isNaN(start)) continue;
    const end = parts.length > 1 ? parseInt(parts[1], 10) : start;
    if (Number.isNaN(end)) continue;

    const min = Math.min(start, end);
    const max = Math.max(start, end);
    if (ayahNumber >= min && ayahNumber <= max) {
      return true;
    }
  }

  return false;
};

/**
 * Returns the action button label for an Azkar counter card:
 * - "تم القراءة" once targetCount is reached
 * - "مرة أخرى" when targetCount > 1 and user has already started counting
 * - "ابدأ العد" initially (or before completion)
 */
export const getAzkarButtonLabel = (currentCount: number, targetCount: number): string => {
  if (currentCount >= targetCount) return 'تم القراءة';
  if (targetCount > 1 && currentCount > 0) return 'مرة أخرى';
  return 'ابدأ العد';
};

