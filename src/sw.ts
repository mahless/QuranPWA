import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

interface ManifestEntry {
  url: string;
  revision: string | null;
}

interface SwWindowClient {
  url: string;
  focus?: () => Promise<SwWindowClient>;
}

interface SwClients {
  claim: () => Promise<void>;
  matchAll: (options?: { type?: string; includeUncontrolled?: boolean }) => Promise<SwWindowClient[]>;
  openWindow: (url: string) => Promise<SwWindowClient | null>;
}

interface SwRegistration {
  showNotification: (
    title: string,
    options?: NotificationOptions & { renotify?: boolean }
  ) => Promise<void>;
}

interface SwPushEvent extends Event {
  data?: {
    json: () => Record<string, unknown>;
    text: () => string;
  };
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwNotificationEvent extends Event {
  notification: Notification & { data?: { url?: string } };
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwExtendableEvent extends Event {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwGlobalScope {
  __WB_MANIFEST: ManifestEntry[];
  location: Location;
  registration: SwRegistration;
  clients: SwClients;
  skipWaiting: () => Promise<void>;
  addEventListener: (type: string, listener: (event: any) => void) => void;
}

const sw = self as unknown as SwGlobalScope;

precacheAndRoute((self as unknown as { __WB_MANIFEST: ManifestEntry[] }).__WB_MANIFEST || []);
cleanupOutdatedCaches();

if (import.meta.env.PROD) {
  registerRoute(
    new NavigationRoute(createHandlerBoundToURL('/index.html'), {
      denylist: [/^\/api/],
    })
  );
}

sw.addEventListener('install', () => {
  void sw.skipWaiting();
});

sw.addEventListener('activate', (event: SwExtendableEvent) => {
  event.waitUntil(sw.clients.claim());
});

sw.addEventListener('push', (event: SwPushEvent) => {
  let payload: Record<string, unknown> = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    const rawText = event.data?.text();
    payload = rawText ? { body: rawText } : {};
  }

  const title =
    typeof payload.title === 'string' && payload.title
      ? payload.title
      : '🌱 خذ نفساً عميقاً.. حان وقت الذكر';
  const body =
    typeof payload.body === 'string' && payload.body
      ? payload.body
      : 'نوّر قلبك بورد القرآن، وأفضل الأذكار، خطوات بسيطة لأجرٍ وسكينة لا تنتهي.';
  const icon = typeof payload.icon === 'string' ? payload.icon : '/pwa-192x192.png';
  const badge = typeof payload.badge === 'string' ? payload.badge : '/pwa-192x192.png';
  const tag = typeof payload.tag === 'string' ? payload.tag : 'dalel-daily-reminder';
  const url = typeof payload.url === 'string' ? payload.url : '/';

  event.waitUntil(
    sw.registration.showNotification(title, {
      body,
      icon,
      badge,
      dir: 'rtl',
      lang: 'ar',
      tag,
      renotify: true,
      data: { url },
    })
  );
});

sw.addEventListener('notificationclick', (event: SwNotificationEvent) => {
  event.notification.close();
  const targetUrl =
    typeof event.notification.data?.url === 'string' ? event.notification.data.url : '/';

  event.waitUntil(
    sw.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(sw.location.origin) && client.focus) {
          return client.focus();
        }
      }
      return sw.clients.openWindow(targetUrl);
    })
  );
});
