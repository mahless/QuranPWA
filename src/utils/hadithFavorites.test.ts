import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toggleFavoriteHadithId,
  removeFavoriteHadithId,
  getFavoriteHadithsList,
  filterHadithsByFavorites,
} from './hadithFavorites';

test('toggleFavoriteHadithId adds new favorite at the front and removes existing favorite', () => {
  const afterAdd1 = toggleFavoriteHadithId([], 12);
  assert.deepEqual(afterAdd1, [12]);

  const afterAdd2 = toggleFavoriteHadithId(afterAdd1, 45);
  assert.deepEqual(afterAdd2, [45, 12]);

  const afterRemove = toggleFavoriteHadithId(afterAdd2, 12);
  assert.deepEqual(afterRemove, [45]);
});

test('removeFavoriteHadithId removes only the target id', () => {
  assert.deepEqual(removeFavoriteHadithId([1, 2, 3], 2), [1, 3]);
  assert.deepEqual(removeFavoriteHadithId([1, 2, 3], 99), [1, 2, 3]);
});

test('getFavoriteHadithsList preserves save order, deduplicates, and ignores unknown IDs', () => {
  const hadiths = [
    { id: 1, chapter: 'أ' },
    { id: 2, chapter: 'ب' },
    { id: 3, chapter: 'ج' },
  ];

  const list = getFavoriteHadithsList(hadiths, [3, 999, 1, 3]);
  assert.deepEqual(
    list.map((h) => h.id),
    [3, 1]
  );
});

test('filterHadithsByFavorites returns all when disabled and only saved when enabled', () => {
  const hadiths = [{ id: 10 }, { id: 20 }, { id: 30 }];
  assert.deepEqual(
    filterHadithsByFavorites(hadiths, [20], false).map((h) => h.id),
    [10, 20, 30]
  );
  assert.deepEqual(
    filterHadithsByFavorites(hadiths, [30, 10], true).map((h) => h.id),
    [10, 30]
  );
  assert.deepEqual(filterHadithsByFavorites(hadiths, [], true), []);
});
