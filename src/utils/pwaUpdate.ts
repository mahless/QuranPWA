export interface PwaRegisterCallbacks {
  immediate?: boolean;
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
}

export type RegisterSWFn = (options?: PwaRegisterCallbacks) => (reloadPage?: boolean) => Promise<void>;

const UPDATE_RELOAD_TS_KEY = 'pwa_sw_update_reload_ts';
const DEFAULT_UPDATE_CHECK_COOLDOWN_MS = 15_000;
const DEFAULT_RELOAD_COOLDOWN_MS = 10_000;

export function shouldCheckForAppUpdate(
  nowMs: number,
  lastCheckMs: number,
  isOnline: boolean,
  cooldownMs: number = DEFAULT_UPDATE_CHECK_COOLDOWN_MS
): boolean {
  if (!isOnline) return false;
  if (lastCheckMs <= 0) return true;
  return nowMs - lastCheckMs >= cooldownMs;
}

export function shouldReloadOnControllerChange(options: {
  hadControllerBeforeRegister: boolean;
  nowMs: number;
  lastReloadMs: number;
  cooldownMs?: number;
}): boolean {
  if (!options.hadControllerBeforeRegister) return false;
  const cooldown = options.cooldownMs ?? DEFAULT_RELOAD_COOLDOWN_MS;
  if (options.lastReloadMs > 0 && options.nowMs - options.lastReloadMs < cooldown) {
    return false;
  }
  return true;
}

export function activateWaitingServiceWorker(
  registration: { waiting?: { postMessage: (message: unknown) => void } | null } | null | undefined
): boolean {
  if (!registration?.waiting) return false;
  try {
    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  } catch {
    return false;
  }
}

export function registerAutoUpdatePWA(registerSW: RegisterSWFn): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const hadControllerBeforeRegister = Boolean(navigator.serviceWorker.controller);
  let activeRegistration: ServiceWorkerRegistration | undefined;
  let lastUpdateCheckMs = 0;
  let reloadScheduled = false;

  const triggerUpdateCheck = (force = false) => {
    if (!activeRegistration || !navigator.onLine) return;
    const now = Date.now();
    if (!force && !shouldCheckForAppUpdate(now, lastUpdateCheckMs, navigator.onLine)) {
      return;
    }
    lastUpdateCheckMs = now;
    void activeRegistration.update().catch(() => {});
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadScheduled) return;

    let lastReloadMs = 0;
    try {
      lastReloadMs = Number(sessionStorage.getItem(UPDATE_RELOAD_TS_KEY) || '0');
    } catch {
      lastReloadMs = 0;
    }

    const now = Date.now();
    if (
      !shouldReloadOnControllerChange({
        hadControllerBeforeRegister,
        nowMs: now,
        lastReloadMs,
      })
    ) {
      return;
    }

    reloadScheduled = true;
    try {
      sessionStorage.setItem(UPDATE_RELOAD_TS_KEY, String(now));
    } catch {
      // Ignore sessionStorage restrictions
    }
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onNeedRefresh() {
      activateWaitingServiceWorker(activeRegistration);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      activeRegistration = registration;

      // Immediately activate if an updated worker is already waiting
      activateWaitingServiceWorker(registration);

      // Watch for updates discovered during or after registration
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            activateWaitingServiceWorker(registration);
          }
        });
      });

      // Check immediately on app launch
      triggerUpdateCheck(true);
    },
  });

  window.addEventListener('online', () => {
    triggerUpdateCheck(true);
  });

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      triggerUpdateCheck(true);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      triggerUpdateCheck(false);
    }
  });
}
