import { Bookmark } from '../store/useStore';

export const JUZ_30_NUMBER = 30;
export const JUZ_30_START_SURAH = 78;
export const JUZ_30_END_SURAH = 114;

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
