import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const __APP_BUILD_ID__: string;
declare const __APP_VERSION__: string;

const OFFLINE_FALLBACK_CACHE = 'offline-assets-v3';
const APP_BUILD_ID = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '2.1.0';

interface ManifestEntry {
  url: string;
  revision: string | null;
}

interface SwWindowClient {
  postMessage: (message: unknown) => void;
}

interface SwClients {
  claim: () => Promise<void>;
  matchAll: (options?: {
    type?: 'window' | 'worker' | 'sharedworker' | 'all';
    includeUncontrolled?: boolean;
  }) => Promise<SwWindowClient[]>;
}

interface SwExtendableEvent extends Event {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwMessageEvent extends SwExtendableEvent {
  data?: {
    type?: string;
    urls?: string[];
    force?: boolean;
  };
  ports?: readonly MessagePort[];
}

interface SwGlobalScope {
  __WB_MANIFEST: ManifestEntry[];
  clients: SwClients;
  skipWaiting: () => Promise<void>;
  addEventListener: {
    (type: 'install', listener: (event: SwExtendableEvent) => void): void;
    (type: 'activate', listener: (event: SwExtendableEvent) => void): void;
    (type: 'message', listener: (event: SwMessageEvent) => void): void;
  };
}

const sw = self as unknown as SwGlobalScope;
const manifestEntries = (self as unknown as { __WB_MANIFEST: ManifestEntry[] }).__WB_MANIFEST || [];

precacheAndRoute(manifestEntries);
cleanupOutdatedCaches();

if (import.meta.env.PROD) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [/^\/api/, /^\/version\.json$/],
    })
  );

  // Cache-first fallback route for same-origin icons, images, fonts, assets, and manifest
  registerRoute(
    ({ request, url }) => {
      if (url.origin !== self.location.origin) return false;
      if (url.pathname.startsWith('/api/') || url.pathname === '/version.json') return false;
      return (
        request.destination === 'image' ||
        request.destination === 'font' ||
        request.destination === 'style' ||
        request.destination === 'script' ||
        url.pathname === '/manifest.webmanifest' ||
        url.pathname.startsWith('/icons/') ||
        url.pathname.startsWith('/images/') ||
        url.pathname.startsWith('/fonts/')
      );
    },
    async ({ request }) => {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) {
        return cached;
      }
      const networkResponse = await fetch(request);
      const contentType = networkResponse.headers.get('content-type') || '';
      if (networkResponse.ok && !contentType.includes('text/html')) {
        const cache = await caches.open(OFFLINE_FALLBACK_CACHE);
        await cache.put(request, networkResponse.clone());
      }
      return networkResponse;
    }
  );
}

function isImmutableHashedAsset(urlPath: string): boolean {
  return /^\/assets\/.*-[A-Za-z0-9_-]{6,}\.(js|css|woff2?|ttf|png|svg)$/.test(urlPath);
}

async function warmAllManifestAndStaticAssets(extraUrls: string[] = [], force = false): Promise<number> {
  const urlSet = new Set<string>();
  for (const entry of manifestEntries) {
    if (entry?.url) {
      const normalized = entry.url.startsWith('/') ? entry.url : `/${entry.url}`;
      urlSet.add(normalized);
    }
  }
  for (const raw of extraUrls) {
    if (typeof raw === 'string' && raw.trim()) {
      const normalized = raw.trim().startsWith('/') ? raw.trim() : `/${raw.trim()}`;
      urlSet.add(normalized);
    }
  }

  const allUrls = Array.from(urlSet);
  const cache = await caches.open(OFFLINE_FALLBACK_CACHE);
  let syncedCount = 0;

  const concurrency = 6;
  for (let i = 0; i < allUrls.length; i += concurrency) {
    const batch = allUrls.slice(i, i + concurrency);
    await Promise.allSettled(
      batch.map(async (assetUrl) => {
        const shouldSkipIfCached = !force || isImmutableHashedAsset(assetUrl);
        if (shouldSkipIfCached) {
          const existing = await caches.match(assetUrl, { ignoreSearch: true });
          if (existing) return;
        }
        const response = await fetch(assetUrl, {
          cache: force ? 'no-store' : 'no-cache',
          credentials: 'same-origin',
        });
        const contentType = response.headers.get('content-type') || '';
        const isHtmlDoc = assetUrl === '/' || assetUrl === '/index.html';
        if (response.ok && (isHtmlDoc || !contentType.includes('text/html'))) {
          await cache.put(assetUrl, response.clone());
          syncedCount += 1;
        }
      })
    );
  }

  return syncedCount;
}

async function broadcastActivatedBuild() {
  try {
    const windowClients = await sw.clients.matchAll({
      type: 'window',
      includeUncontrolled: true,
    });
    for (const client of windowClients) {
      client.postMessage({ type: 'SW_ACTIVATED', buildId: APP_BUILD_ID, version: APP_VERSION });
    }
  } catch {
    // Ignore client broadcast errors
  }
}

sw.addEventListener('install', () => {
  // Stay in waiting state when an active controller exists so the UI can
  // show a non-disruptive "حدّث الآن" banner. First-ever installs activate normally.
});

sw.addEventListener('activate', (event: SwExtendableEvent) => {
  event.waitUntil(
    (async () => {
      await sw.clients.claim();
      await Promise.all([
        caches.delete('offline-assets-v1').catch(() => false),
        caches.delete('offline-assets-v2').catch(() => false),
      ]);
      await broadcastActivatedBuild();
      await warmAllManifestAndStaticAssets([], true).catch(() => 0);
    })()
  );
});

sw.addEventListener('message', (event: SwMessageEvent) => {
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(sw.skipWaiting());
    return;
  }

  if (event.data?.type !== 'WARM_OFFLINE_ASSETS') {
    return;
  }

  const extraUrls = Array.isArray(event.data.urls) ? event.data.urls : [];
  const force = Boolean(event.data.force);
  const replyPort = event.ports?.[0];

  event.waitUntil(
    warmAllManifestAndStaticAssets(extraUrls, force)
      .then((syncedCount) => {
        replyPort?.postMessage({ ok: true, syncedCount });
      })
      .catch(() => {
        replyPort?.postMessage({ ok: false, syncedCount: 0 });
      })
  );
});
