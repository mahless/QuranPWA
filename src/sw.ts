import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

const OFFLINE_FALLBACK_CACHE = 'offline-assets-v3';

interface ManifestEntry {
  url: string;
  revision: string | null;
}

interface SwClients {
  claim: () => Promise<void>;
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
      denylist: [/^\/api/],
    })
  );

  // Cache-first fallback route for same-origin icons, images, fonts, assets, and manifest
  registerRoute(
    ({ request, url }) => {
      if (url.origin !== self.location.origin) return false;
      if (url.pathname.startsWith('/api/')) return false;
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
      if (networkResponse.ok) {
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
          cache: force ? 'reload' : 'no-cache',
          credentials: 'same-origin',
        });
        if (response.ok) {
          await cache.put(assetUrl, response.clone());
          syncedCount += 1;
        }
      })
    );
  }

  return syncedCount;
}

sw.addEventListener('install', (event: SwExtendableEvent) => {
  event.waitUntil(sw.skipWaiting());
});

sw.addEventListener('activate', (event: SwExtendableEvent) => {
  event.waitUntil(
    Promise.all([
      sw.clients.claim(),
      caches.delete('offline-assets-v1').catch(() => false),
      caches.delete('offline-assets-v2').catch(() => false),
      warmAllManifestAndStaticAssets([], true).catch(() => 0),
    ])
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
