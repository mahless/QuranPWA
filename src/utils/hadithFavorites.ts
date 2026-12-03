export function toggleFavoriteHadithId(favorites: number[], hadithId: number): number[] {
  if (favorites.includes(hadithId)) {
    return favorites.filter((id) => id !== hadithId);
  }
  return [hadithId, ...favorites];
}

export function removeFavoriteHadithId(favorites: number[], hadithId: number): number[] {
  return favorites.filter((id) => id !== hadithId);
}

export function getFavoriteHadithsList<T extends { id: number }>(
  hadiths: readonly T[],
  favoriteIds: readonly number[]
): T[] {
  const byId = new Map(hadiths.map((hadith) => [hadith.id, hadith]));
  const result: T[] = [];
  const seen = new Set<number>();

  for (const id of favoriteIds) {
    if (seen.has(id)) continue;
    const item = byId.get(id);
    if (item) {
      seen.add(id);
      result.push(item);
    }
  }

  return result;
}

export function filterHadithsByFavorites<T extends { id: number }>(
  hadiths: readonly T[],
  favoriteIds: readonly number[],
  onlyFavorites: boolean
): T[] {
  if (!onlyFavorites) return [...hadiths];
  const favSet = new Set(favoriteIds);
  return hadiths.filter((hadith) => favSet.has(hadith.id));
}
