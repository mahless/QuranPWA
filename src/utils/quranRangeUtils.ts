import juzMapping from '../data/juz_mapping.json';
import { Bookmark } from '../store/useStore';

export const JUZ_30_NUMBER = 30;
export const JUZ_30_START_SURAH = 78;
export const JUZ_30_END_SURAH = 114;

export interface JuzMappingEntry {
  juz: number;
  surah: number;
  ayah: number;
}

export interface VerseScrollAnchor {
  surahId: number;
  number: number;
  top: number;
  bottom: number;
}

export function isJuz30FullPage(
  surahId: number | undefined,
  juzParam: string | null,
  endSurahParam: string | null,
  isWird: boolean
): boolean {
  if (surahId !== JUZ_30_START_SURAH) return false;
  if (juzParam === String(JUZ_30_NUMBER)) return true;
  if (!isWird && endSurahParam === String(JUZ_30_END_SURAH)) return true;
  return false;
}

export function resolveSurahRange(
  startSurahId: number,
  endSurahParam: string | null,
  isJuz30Page: boolean
): { startSurah: number; endSurah: number } {
  if (isJuz30Page) {
    return { startSurah: JUZ_30_START_SURAH, endSurah: JUZ_30_END_SURAH };
  }
  const parsedEnd = endSurahParam ? parseInt(endSurahParam, 10) : NaN;
  const endSurah = Number.isFinite(parsedEnd) && parsedEnd >= startSurahId ? parsedEnd : startSurahId;
  return { startSurah: startSurahId, endSurah };
}

export function getJuzRoute(juz: { juz: number; surah: number; ayah: number }): string {
  if (juz.juz === JUZ_30_NUMBER) {
    return `/surahs/${JUZ_30_START_SURAH}?juz=${JUZ_30_NUMBER}`;
  }
  return `/surahs/${juz.surah}?v=${juz.ayah}`;
}

export function getBookmarkRoute(bookmark: Pick<Bookmark, 'surahId' | 'verseNumber' | 'juzNumber'>): string {
  if (bookmark.juzNumber === JUZ_30_NUMBER && bookmark.surahId === JUZ_30_START_SURAH) {
    return `/surahs/${JUZ_30_START_SURAH}?juz=${JUZ_30_NUMBER}`;
  }
  return bookmark.verseNumber
    ? `/surahs/${bookmark.surahId}?v=${bookmark.verseNumber}`
    : `/surahs/${bookmark.surahId}`;
}

/**
 * Resolves the exact Juz (1..30) for any (surahId, ayahNumber).
 * Clamps verse_0 (Basmalah) to 1 so Surahs whose Juz starts at Ayah 1
 * (e.g., Juz 14 at 15:1, Juz 15 at 17:1, Juz 17 at 21:1, etc.) never fall back
 * to the previous Juz.
 */
export function resolveJuzForVerse(
  surahId: number,
  ayahNumber: number,
  mapping: ReadonlyArray<JuzMappingEntry> = juzMapping
): number | null {
  if (!Number.isFinite(surahId) || surahId < 1 || mapping.length === 0) {
    return null;
  }

  const effectiveAyah = Math.max(1, Number.isFinite(ayahNumber) ? Math.floor(ayahNumber) : 1);
  const sortedDesc = [...mapping].sort((a, b) => b.juz - a.juz);

  const matched = sortedDesc.find(
    (entry) =>
      entry.surah < surahId || (entry.surah === surahId && entry.ayah <= effectiveAyah)
  );

  return matched ? matched.juz : null;
}

/**
 * Determines whether the inline Juz divider banner should be displayed before a rendered verse.
 */
export function shouldShowInlineJuzBanner(params: {
  juzEntry: JuzMappingEntry | undefined;
  isFocusMode: boolean;
  isFirstRendered: boolean;
  isSurahChanged: boolean;
  hasStartAyahParam: boolean;
}): boolean {
  const { juzEntry, isFocusMode, isFirstRendered, isSurahChanged, hasStartAyahParam } = params;
  if (!juzEntry || isFocusMode) return false;
  return juzEntry.ayah > 1 || isSurahChanged || (isFirstRendered && hasStartAyahParam);
}

/**
 * Picks the active verse anchor closest to the reading focal line without
 * failing on inline spaces, AyahNumber buttons, or Juz divider banners.
 */
export function resolveActiveVerseFromAnchors(
  anchors: ReadonlyArray<VerseScrollAnchor>,
  anchorY: number,
  scrollY: number,
  topStickThreshold: number = 24
): { surahId: number; number: number } | null {
  if (anchors.length === 0) return null;

  if (scrollY <= topStickThreshold) {
    return { surahId: anchors[0].surahId, number: anchors[0].number };
  }

  let best: VerseScrollAnchor | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const anchor of anchors) {
    const distance =
      anchorY < anchor.top
        ? anchor.top - anchorY
        : anchorY > anchor.bottom
          ? anchorY - anchor.bottom
          : 0;

    if (distance < bestDistance) {
      bestDistance = distance;
      best = anchor;
      if (distance === 0) break;
    }
  }

  return best ? { surahId: best.surahId, number: best.number } : null;
}
