export const OFFLINE_CACHE_NAME = 'offline-assets-v3';

export const CRITICAL_OFFLINE_ASSETS = [
  '/',
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/icons/ornament.png',
  '/icons/prophet_mosque_icon.png',
  '/icons/hadith_icon.png',
  '/icons/kaaba.png',
  '/icons/medina.png',
  '/images/quran_rehal.png',
  '/fonts/Cairo-Regular.woff2',
  '/fonts/JannaLT-Regular.ttf',
  '/fonts/UthmanicHafs_V22.ttf',
  '/fonts/KFGQPC_Hafs_V30.ttf',
] as const;

export type OfflineSyncReason = 'install' | 'online' | 'startup';

export interface OfflineSyncResult {
  syncedCount: number;
  totalChecked: number;
  skippedOffline: boolean;
}

export function dedupeOfflineUrls(urls: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of urls) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }

  return result;
}

export async function findMissingCacheUrls(
  urls: readonly string[],
  hasCachedMatch: (url: string) => Promise<boolean>,
  force = false
): Promise<string[]> {
  const deduped = dedupeOfflineUrls(urls);
  if (force) return deduped;

  const missing: string[] = [];
  for (const url of deduped) {
    const exists = await hasCachedMatch(url);
    if (!exists) {
      missing.push(url);
    }
  }
  return missing;
}

async function warmAssetsViaServiceWorker(urls: readonly string[], force: boolean): Promise<number> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return 0;
  }

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration) {
      await registration.update().catch(() => {});
    }

    const worker = registration?.active || registration?.waiting || navigator.serviceWorker.controller;
    if (!worker) {
      return 0;
    }

    return await new Promise<number>((resolve) => {
      const channel = new MessageChannel();
      const timeout = window.setTimeout(() => resolve(0), 25000);

      channel.port1.onmessage = (event) => {
        window.clearTimeout(timeout);
        const count = typeof event.data?.syncedCount === 'number' ? event.data.syncedCount : 0;
        resolve(count);
      };

      worker.postMessage(
        {
          type: 'WARM_OFFLINE_ASSETS',
          urls: dedupeOfflineUrls(urls),
          force,
        },
        [channel.port2]
      );
    });
  } catch {
    return 0;
  }
}

async function warmCriticalAssetsDirectly(urls: readonly string[], force: boolean): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return 0;
  }

  try {
    const cache = await window.caches.open(OFFLINE_CACHE_NAME);
    const urlsToFetch = await findMissingCacheUrls(
      urls,
      async (url) => {
        const match = await cache.match(url, { ignoreSearch: true });
        return Boolean(match);
      },
      force
    );

    if (urlsToFetch.length === 0) {
      return 0;
    }

    let synced = 0;
    const concurrency = 4;

    for (let i = 0; i < urlsToFetch.length; i += concurrency) {
      const batch = urlsToFetch.slice(i, i + concurrency);
      await Promise.allSettled(
        batch.map(async (url) => {
          const response = await fetch(url, {
            cache: force ? 'reload' : 'no-cache',
            credentials: 'same-origin',
          });
          if (response.ok) {
            await cache.put(url, response.clone());
            synced += 1;
          }
        })
      );
    }

    return synced;
  } catch {
    return 0;
  }
}

let inFlightSync: Promise<OfflineSyncResult> | null = null;
const OFFLINE_VERSION_STORAGE_KEY = 'offline_assets_version';

export async function syncOfflineAssets(options: {
  reason: OfflineSyncReason;
  force?: boolean;
  urls?: readonly string[];
}): Promise<OfflineSyncResult> {
  if (typeof navigator === 'undefined' || !navigator.onLine) {
    return { syncedCount: 0, totalChecked: 0, skippedOffline: true };
  }

  let versionUpgraded = false;
  try {
    versionUpgraded = localStorage.getItem(OFFLINE_VERSION_STORAGE_KEY) !== OFFLINE_CACHE_NAME;
  } catch {
    versionUpgraded = false;
  }

  const force = Boolean(options.force) || versionUpgraded;

  if (inFlightSync && !force) {
    return inFlightSync;
  }

  const targetUrls = dedupeOfflineUrls(options.urls ?? CRITICAL_OFFLINE_ASSETS);

  const run = async (): Promise<OfflineSyncResult> => {
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        void navigator.storage.persist().catch(() => {});
      }
    } catch {
      // Ignore unsupported storage.persist
    }

    const [swSynced, clientSynced] = await Promise.all([
      warmAssetsViaServiceWorker(targetUrls, force),
      warmCriticalAssetsDirectly(targetUrls, force),
    ]);

    try {
      localStorage.setItem(OFFLINE_VERSION_STORAGE_KEY, OFFLINE_CACHE_NAME);
    } catch {
      // Ignore localStorage restrictions
    }

    return {
      syncedCount: Math.max(swSynced, clientSynced),
      totalChecked: targetUrls.length,
      skippedOffline: false,
    };
  };

  inFlightSync = run().finally(() => {
    inFlightSync = null;
  });

  return inFlightSync;
}
