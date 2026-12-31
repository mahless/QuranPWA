import React from 'react';
import Search from './Search';

/**
 * Preserves backwards compatibility for bookmarks or links pointing to /verse-search
 * by opening the unified search screen directly on the Quran tab.
 */
export default function VerseSearch() {
  return <Search initialTab="verses" />;
}
