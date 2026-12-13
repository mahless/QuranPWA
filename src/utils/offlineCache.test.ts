import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CRITICAL_OFFLINE_ASSETS,
  dedupeOfflineUrls,
  findMissingCacheUrls,
  syncOfflineAssets,
} from './offlineCache';

test('CRITICAL_OFFLINE_ASSETS includes every icon, image, font, and PWA icon in public/', () => {
  const publicDir = path.join(process.cwd(), 'public');
  const discoveredFiles: string[] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (path.relative(publicDir, fullPath).replace(/\\/g, '/') === 'assets/aistudio') continue;
        walk(fullPath);
      } else {
        const rel = '/' + path.relative(publicDir, fullPath).replace(/\\/g, '/');
        discoveredFiles.push(rel);
      }
    }
  }

  walk(publicDir);

  const assetSet = new Set<string>(CRITICAL_OFFLINE_ASSETS);
  for (const file of discoveredFiles) {
    assert.ok(
      assetSet.has(file),
      `Missing public asset in CRITICAL_OFFLINE_ASSETS: ${file}`
    );
  }
  assert.ok(assetSet.has('/'), 'Root document / must be in CRITICAL_OFFLINE_ASSETS');
  assert.ok(assetSet.has('/manifest.webmanifest'), 'Web manifest must be in CRITICAL_OFFLINE_ASSETS');
});

test('dedupeOfflineUrls normalizes leading slashes and preserves unique order', () => {
  assert.deepEqual(
    dedupeOfflineUrls(['/icons/kaaba.png', 'icons/kaaba.png', ' /fonts/Cairo-Regular.woff2 ', '']),
    ['/icons/kaaba.png', '/fonts/Cairo-Regular.woff2']
  );
});

test('findMissingCacheUrls skips already-cached assets unless force=true', async () => {
  const cached = new Set(['/icons/kaaba.png', '/pwa-192x192.png']);
  const urls = ['/icons/kaaba.png', '/icons/medina.png', '/pwa-192x192.png'];

  const missing = await findMissingCacheUrls(urls, async (url) => cached.has(url), false);
  assert.deepEqual(missing, ['/icons/medina.png']);

  const forced = await findMissingCacheUrls(urls, async (url) => cached.has(url), true);
  assert.deepEqual(forced, ['/icons/kaaba.png', '/icons/medina.png', '/pwa-192x192.png']);
});

test('syncOfflineAssets skips gracefully when navigator is offline', async () => {
  const result = await syncOfflineAssets({ reason: 'online' });
  assert.equal(result.skippedOffline, true);
  assert.equal(result.syncedCount, 0);
});
