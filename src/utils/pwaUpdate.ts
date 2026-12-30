import { useUpdateStore } from '../store/useUpdateStore';

export interface PwaRegisterCallbacks {
  immediate?: boolean;
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
}

export type RegisterSWFn = (options?: PwaRegisterCallbacks) => (reloadPage?: boolean) => Promise<void>;

const UPDATE_RELOAD_TS_KEY = 'pwa_sw_update_reload_ts';
const DEFAULT_UPDATE_CHECK_COOLDOWN_MS = 15_000;
const DEFAULT_RELOAD_COOLDOWN_MS = 10_000;
export const PERIODIC_UPDATE_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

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

export function isBuildMismatch(
  localBuildId: string | undefined | null,
  remoteBuildId: string | undefined | null
): boolean {
  if (!localBuildId || !remoteBuildId) return false;
  if (localBuildId === 'dev' || remoteBuildId === 'dev') return false;
  return localBuildId.trim() !== remoteBuildId.trim();
}

export function isChunkLoadErrorMessage(error: unknown): boolean {
  const msg =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : String(error ?? '');

  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Expected a JavaScript') ||
    msg.includes('MIME type') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('Loading chunk') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Unable to preload CSS') ||
    msg.includes("reading 'useContext'") ||
    msg.includes("reading 'useState'") ||
    msg.includes("reading 'useCallback'") ||
    msg.includes('Invalid hook call')
  );
}

export function canTriggerSafeReload(
  nowMs: number,
  lastReloadMs: number,
  cooldownMs: number = DEFAULT_RELOAD_COOLDOWN_MS
): boolean {
  if (lastReloadMs > 0 && nowMs - lastReloadMs < cooldownMs) {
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

function getLastReloadMs(): number {
  try {
    return Number(sessionStorage.getItem(UPDATE_RELOAD_TS_KEY) || '0');
  } catch {
    return 0;
  }
}

function markReloadAttempt(nowMs: number): void {
  try {
    sessionStorage.setItem(UPDATE_RELOAD_TS_KEY, String(nowMs));
  } catch {
    // Ignore sessionStorage restrictions
  }
}

function performSafeReload(cooldownMs: number = DEFAULT_RELOAD_COOLDOWN_MS): boolean {
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  if (!canTriggerSafeReload(now, getLastReloadMs(), cooldownMs)) {
    return false;
  }
  markReloadAttempt(now);
  window.location.reload();
  return true;
}

async function resolveActiveRegistration(
  cachedReg?: ServiceWorkerRegistration
): Promise<ServiceWorkerRegistration | undefined> {
  if (cachedReg) return cachedReg;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    return await navigator.serviceWorker.getRegistration();
  } catch {
    return undefined;
  }
}

export async function recoverFromChunkError(): Promise<boolean> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return false;
  }

  const now = Date.now();
  if (!canTriggerSafeReload(now, getLastReloadMs(), 4_000)) {
    return false;
  }

  try {
    const registration = await resolveActiveRegistration();
    if (registration) {
      await registration.update().catch(() => {});
      activateWaitingServiceWorker(registration);
    }
  } catch {
    // Continue to safe reload
  }

  return performSafeReload(4_000);
}

export function getAppVersion(): string {
  if (typeof __APP_VERSION__ === 'string' && __APP_VERSION__) {
    return __APP_VERSION__;
  }
  return '2.1.0';
}

function getCurrentBuildId(explicitBuildId?: string): string {
  if (explicitBuildId) return explicitBuildId;
  if (typeof __APP_BUILD_ID__ === 'string' && __APP_BUILD_ID__) return __APP_BUILD_ID__;
  if (typeof document !== 'undefined') {
    return document.querySelector('meta[name="app-build-id"]')?.getAttribute('content') || '';
  }
  return '';
}

export function registerAutoUpdatePWA(registerSW: RegisterSWFn, explicitBuildId?: string): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }

  const currentBuildId = getCurrentBuildId(explicitBuildId);
  const hadControllerBeforeRegister = Boolean(navigator.serviceWorker.controller);
  let activeRegistration: ServiceWorkerRegistration | undefined;
  let lastUpdateCheckMs = 0;
  let reloadScheduled = false;
  let userRequestedUpdate = false;
  let detectedRemoteVersion: string | null = null;

  const scheduleReload = () => {
    if (reloadScheduled) return;
    if (performSafeReload(DEFAULT_RELOAD_COOLDOWN_MS)) {
      reloadScheduled = true;
    }
  };

  const applyPendingUpdate = () => {
    if (userRequestedUpdate) return;
    userRequestedUpdate = true;
    useUpdateStore.getState().setUpdating();

    void resolveActiveRegistration(activeRegistration).then((reg) => {
      if (reg) {
        activeRegistration = reg;
        const sent = activateWaitingServiceWorker(reg);
        if (sent) {
          // Wait briefly for controllerchange, then fallback reload cleanly
          window.setTimeout(() => scheduleReload(), 1500);
          return;
        }
        void reg.update().catch(() => {});
      }
      window.setTimeout(() => scheduleReload(), 600);
    });
  };

  const notifyUpdateAvailable = (version?: string | null, forceShow = false) => {
    if (version) {
      detectedRemoteVersion = version;
    }
    useUpdateStore.getState().setUpdateAvailable({
      version: detectedRemoteVersion,
      applyUpdate: applyPendingUpdate,
      forceShow,
    });
  };

  const checkRemoteVersion = async () => {
    if (!navigator.onLine || !currentBuildId) return;
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!response.ok) return;
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = (await response.json()) as { version?: string; buildId?: string };
      if (!isBuildMismatch(currentBuildId, data.buildId)) {
        return;
      }

      const reg = await resolveActiveRegistration(activeRegistration);
      if (reg) {
        activeRegistration = reg;
        void reg.update().catch(() => {});
      }

      notifyUpdateAvailable(data.version ?? null);
    } catch {
      // Offline or unreachable — skip silently
    }
  };

  const triggerUpdateCheck = (force = false) => {
    if (!navigator.onLine) return;
    const now = Date.now();
    if (!force && !shouldCheckForAppUpdate(now, lastUpdateCheckMs, navigator.onLine)) {
      return;
    }
    lastUpdateCheckMs = now;

    void resolveActiveRegistration(activeRegistration).then((reg) => {
      if (reg) {
        activeRegistration = reg;
        if (reg.waiting && navigator.serviceWorker.controller) {
          notifyUpdateAvailable(detectedRemoteVersion);
        }
        void reg.update().catch(() => {});
      }
    });

    void checkRemoteVersion();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadScheduled) return;

    if (userRequestedUpdate) {
      scheduleReload();
      return;
    }

    if (
      shouldReloadOnControllerChange({
        hadControllerBeforeRegister,
        nowMs: Date.now(),
        lastReloadMs: getLastReloadMs(),
      })
    ) {
      // Another tab or browser update activated a new SW — prompt cleanly instead of cutting off reading
      notifyUpdateAvailable(detectedRemoteVersion, true);
    }
  });

  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as { type?: string; buildId?: string; version?: string } | undefined;
    if (data?.type === 'SW_ACTIVATED' && isBuildMismatch(currentBuildId, data.buildId)) {
      if (userRequestedUpdate) {
        scheduleReload();
      } else {
        notifyUpdateAvailable(data.version ?? null);
      }
    }
  });

  registerSW({
    immediate: true,
    onNeedRefresh() {
      notifyUpdateAvailable(detectedRemoteVersion);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      activeRegistration = registration;

      // Prompt if an updated worker is already waiting
      if (registration.waiting && navigator.serviceWorker.controller) {
        notifyUpdateAvailable(detectedRemoteVersion);
      }

      // Watch for updates discovered during or after registration
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            notifyUpdateAvailable(detectedRemoteVersion);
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

  window.addEventListener('focus', () => {
    triggerUpdateCheck(false);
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

  const navWithConnection = navigator as Navigator & {
    connection?: EventTarget;
  };
  navWithConnection.connection?.addEventListener?.('change', () => {
    if (navigator.onLine) {
      triggerUpdateCheck(true);
    }
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      triggerUpdateCheck(false);
    }
  }, PERIODIC_UPDATE_INTERVAL_MS);
}
