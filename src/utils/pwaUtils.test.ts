import test from 'node:test';
import assert from 'node:assert/strict';
import { isIOSUserAgent, isStandaloneDisplay, readWithLegacyMigration } from './pwaUtils';

test('isIOSUserAgent detects iPhone, iPad, and iPod while rejecting Android/Desktop', () => {
  assert.equal(isIOSUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), true);
  assert.equal(isIOSUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)'), true);
  assert.equal(isIOSUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), false);
  assert.equal(isIOSUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), false);
});

test('isStandaloneDisplay handles display-mode media query and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplay({ matchMediaStandalone: true, navigatorStandalone: false }), true);
  assert.equal(isStandaloneDisplay({ matchMediaStandalone: false, navigatorStandalone: true }), true);
  assert.equal(isStandaloneDisplay({ matchMediaStandalone: false, navigatorStandalone: false }), false);
});

test('readWithLegacyMigration migrates CapacitorStorage keys seamlessly', () => {
  const map = new Map<string, string>([
    ['CapacitorStorage.quran-guide-storage', '{"state":{"bookmarks":[1]}}'],
  ]);
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  const result = readWithLegacyMigration(mockStorage, 'quran-guide-storage');
  assert.equal(result, '{"state":{"bookmarks":[1]}}');
  assert.equal(map.get('quran-guide-storage'), '{"state":{"bookmarks":[1]}}');
});
