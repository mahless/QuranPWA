import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isIOSUserAgent,
  isStandaloneDisplay,
  readWithLegacyMigration,
  resolveOfflineDisplayState,
  shouldShowFloatingInstallBanner,
} from './pwaUtils';

function readPngHeader(filePath: string) {
  const buf = fs.readFileSync(filePath);
  const signature = buf.subarray(0, 8);
  assert.deepEqual(
    Array.from(signature),
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    `${filePath} must be a valid PNG`
  );
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf.readUInt8(24),
    colorType: buf.readUInt8(25),
  };
}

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

test('PWA icon PNGs are 8-bit standard PNGs matching declared dimensions', () => {
  const root = process.cwd();
  const expected: Array<[string, number, number]> = [
    ['public/pwa-192x192.png', 192, 192],
    ['public/pwa-512x512.png', 512, 512],
    ['public/pwa-maskable-512x512.png', 512, 512],
    ['public/apple-touch-icon.png', 180, 180],
  ];

  for (const [relPath, w, h] of expected) {
    const header = readPngHeader(path.join(root, relPath));
    assert.equal(header.width, w, `${relPath} width`);
    assert.equal(header.height, h, `${relPath} height`);
    assert.equal(header.bitDepth, 8, `${relPath} must use 8-bit PNG depth for WebAPK compatibility`);
  }
});

test('vercel.json includes security headers, PWA cache rules, and excludes PWA endpoints from SPA rewrite', () => {
  const vercelPath = path.join(process.cwd(), 'vercel.json');
  const config = JSON.parse(fs.readFileSync(vercelPath, 'utf8')) as {
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    rewrites?: Array<{ source: string; destination: string }>;
  };

  assert.ok(Array.isArray(config.headers) && config.headers.length >= 3);
  const swRule = config.headers.find((h) => h.source === '/sw.js');
  const manifestRule = config.headers.find((h) => h.source === '/manifest.webmanifest');
  assert.ok(swRule?.headers.some((h) => h.key === 'Cache-Control' && h.value.includes('no-cache')));
  assert.ok(manifestRule?.headers.some((h) => h.key === 'Content-Type' && h.value.includes('application/manifest+json')));

  const spaRewrite = config.rewrites?.[0];
  assert.ok(spaRewrite);
  assert.equal(spaRewrite.destination, '/index.html');
  assert.ok(spaRewrite.source.includes('manifest\\.webmanifest'));
  assert.ok(spaRewrite.source.includes('sw\\.js'));
});

test('resolveOfflineDisplayState toggles cleanly between hidden, bottom banner, and header icon', () => {
  assert.equal(resolveOfflineDisplayState({ isOnline: true, isBannerDismissed: false }), 'hidden');
  assert.equal(resolveOfflineDisplayState({ isOnline: true, isBannerDismissed: true }), 'hidden');
  assert.equal(resolveOfflineDisplayState({ isOnline: false, isBannerDismissed: false }), 'banner');
  assert.equal(resolveOfflineDisplayState({ isOnline: false, isBannerDismissed: true }), 'header_icon');
});

test('shouldShowFloatingInstallBanner respects installability, dismissal, installed state, and open modals', () => {
  assert.equal(
    shouldShowFloatingInstallBanner({
      isInstalled: false,
      isInstallable: true,
      isIOS: false,
      isDismissed: false,
      hasOpenModal: false,
    }),
    true
  );
  assert.equal(
    shouldShowFloatingInstallBanner({
      isInstalled: false,
      isInstallable: false,
      isIOS: true,
      isDismissed: false,
      hasOpenModal: false,
    }),
    true
  );
  assert.equal(
    shouldShowFloatingInstallBanner({
      isInstalled: true,
      isInstallable: true,
      isIOS: false,
      isDismissed: false,
      hasOpenModal: false,
    }),
    false
  );
  assert.equal(
    shouldShowFloatingInstallBanner({
      isInstalled: false,
      isInstallable: true,
      isIOS: false,
      isDismissed: true,
      hasOpenModal: false,
    }),
    false
  );
  assert.equal(
    shouldShowFloatingInstallBanner({
      isInstalled: false,
      isInstallable: true,
      isIOS: false,
      isDismissed: false,
      hasOpenModal: true,
    }),
    false
  );
  assert.equal(
    shouldShowFloatingInstallBanner({
      isInstalled: false,
      isInstallable: false,
      isIOS: false,
      isDismissed: false,
      hasOpenModal: false,
    }),
    false
  );
});

