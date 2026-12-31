import { useUpdateStore } from '../store/useUpdateStore';

export interface PwaRegisterCallbacks {
  immediate?: boolean;
  onNeedRefresh?: () => void;
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void;
}

export type RegisterSWFn = (options?: PwaRegisterCallbacks) => (reloadPage?: boolean) => Promise<void>;

const UPDATE_RELOAD_TS_KEY = 'pwa_sw_update_reload_ts';
const UPDATE_RELOADED_BUILD_KEY = 'pwa_sw_reloaded_build';
const DEFAULT_UPDATE_CHECK_COOLDOWN_MS = 15_000;
const DEFAULT_RELOAD_COOLDOWN_MS = 10_000;
const SW_INSTALL_WAIT_TIMEOUT_MS = 12_000;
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

export function shouldAutoReloadForBuild(options: {
  remoteBuildId: string | null | undefined;
  lastReloadedBuildId: string | null | undefined;
  nowMs: number;
  lastReloadMs: number;
  cooldownMs?: number;
}): boolean {
  const { remoteBuildId, lastReloadedBuildId, nowMs, lastReloadMs, cooldownMs } = options;
  if (remoteBuildId && lastReloadedBuildId && remoteBuildId === lastReloadedBuildId) {
    return false;
  }
  return canTriggerSafeReload(nowMs, lastReloadMs, cooldownMs ?? DEFAULT_RELOAD_COOLDOWN_MS);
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

function getLastReloadedBuildId(): string | null {
  try {
    return sessionStorage.getItem(UPDATE_RELOADED_BUILD_KEY);
  } catch {
    return null;
  }
}

function markReloadAttempt(nowMs: number, buildId?: string | null): void {
  try {
    sessionStorage.setItem(UPDATE_RELOAD_TS_KEY, String(nowMs));
    if (buildId) {
      sessionStorage.setItem(UPDATE_RELOADED_BUILD_KEY, buildId);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

function performSafeReload(
  options: { cooldownMs?: number; buildId?: string | null; bypassCooldown?: boolean } = {}
): boolean {
  if (typeof window === 'undefined') return false;
  const now = Date.now();
  const cooldownMs = options.cooldownMs ?? DEFAULT_RELOAD_COOLDOWN_MS;
  if (!options.bypassCooldown && !canTriggerSafeReload(now, getLastReloadMs(), cooldownMs)) {
    return false;
  }
  markReloadAttempt(now, options.buildId);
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

/**
 * Waits for an installing Service Worker to finish installing and enter `waiting`
 * so we never reload prematurely while the old SW is still active (which previously
 * forced users to click "Update Now" twice).
 */
async function waitForWaitingWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs: number = SW_INSTALL_WAIT_TIMEOUT_MS
): Promise<boolean> {
  if (registration.waiting) return true;

  const installing = registration.installing;
  if (!installing) return false;

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ready: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      installing.removeEventListener('statechange', onStateChange);
      resolve(ready);
    };

    const onStateChange = () => {
      if (installing.state === 'installed' || registration.waiting) {
        finish(Boolean(registration.waiting));
      } else if (installing.state === 'redundant') {
        finish(false);
      }
    };

    const timer = window.setTimeout(() => finish(Boolean(registration.waiting)), timeoutMs);
    installing.addEventListener('statechange', onStateChange);
    onStateChange();
  });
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
      await waitForWaitingWorker(registration, 4_000);
      activateWaitingServiceWorker(registration);
    }
  } catch {
    // Continue to safe reload
  }

  return performSafeReload({ cooldownMs: 4_000 });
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
  let updateFlowRunning = false;
  let detectedRemoteVersion: string | null = null;
  let detectedRemoteBuildId: string | null = null;

  const scheduleReload = (bypassCooldown = false) => {
    if (reloadScheduled) return;
    if (performSafeReload({ buildId: detectedRemoteBuildId, bypassCooldown })) {
      reloadScheduled = true;
    }
  };

  const offerManualFallback = () => {
    updateFlowRunning = false;
    useUpdateStore.getState().setUpdateAvailable({
      version: detectedRemoteVersion,
      applyUpdate: () => {
        void runUpdateFlow(true);
      },
      forceShow: true,
    });
  };

  /**
   * Single-pass automatic update flow:
   * 1. Show "جارٍ تحميل التحديث..." while fetching/installing the new SW.
   * 2. Wait for `registration.waiting` to be ready (prevents premature reload).
   * 3. Show "جارٍ تطبيق التحديث دون فقدان بياناتك..." and send SKIP_WAITING.
   * 4. Reload cleanly once `controllerchange` fires (or safe fallback once per buildId).
   */
  const runUpdateFlow = async (userInitiated: boolean) => {
    if (updateFlowRunning || reloadScheduled) return;
    if (!navigator.onLine && !activeRegistration?.waiting) {
      offerManualFallback();
      return;
    }

    updateFlowRunning = true;
    useUpdateStore.getState().setDownloading(detectedRemoteVersion);

    try {
      const reg = await resolveActiveRegistration(activeRegistration);
      if (reg) {
        activeRegistration = reg;

        // If no waiting worker yet, trigger update check and wait for installing SW to finish
        if (!reg.waiting) {
          await reg.update().catch(() => {});
          await waitForWaitingWorker(reg, SW_INSTALL_WAIT_TIMEOUT_MS);
        }

        if (reg.waiting) {
          useUpdateStore.getState().setUpdating();
          const sent = activateWaitingServiceWorker(reg);
          if (sent) {
            // Wait briefly for controllerchange event; fallback reload bypasses cooldown
            // because the user/app already requested activating a verified waiting SW.
            window.setTimeout(() => scheduleReload(true), 2500);
            return;
          }
        }
      }

      // No waiting worker found (e.g., server updated version.json without a new SW file yet).
      // Reload automatically at most once per buildId to prevent loops; otherwise show manual button.
      if (
        userInitiated ||
        shouldAutoReloadForBuild({
          remoteBuildId: detectedRemoteBuildId,
          lastReloadedBuildId: getLastReloadedBuildId(),
          nowMs: Date.now(),
          lastReloadMs: getLastReloadMs(),
        })
      ) {
        useUpdateStore.getState().setUpdating();
        window.setTimeout(() => scheduleReload(userInitiated), 350);
      } else {
        offerManualFallback();
      }
    } catch {
      offerManualFallback();
    }
  };

  const checkRemoteVersion = async () => {
    if (!navigator.onLine || !currentBuildId || updateFlowRunning) return;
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

      detectedRemoteVersion = data.version ?? detectedRemoteVersion;
      detectedRemoteBuildId = data.buildId ?? detectedRemoteBuildId;

      void runUpdateFlow(false);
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
          void runUpdateFlow(false);
          return;
        }
        void reg.update().catch(() => {});
      }
    });

    void checkRemoteVersion();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadScheduled) return;

    if (updateFlowRunning) {
      scheduleReload(true);
      return;
    }

    if (
      shouldReloadOnControllerChange({
        hadControllerBeforeRegister,
        nowMs: Date.now(),
        lastReloadMs: getLastReloadMs(),
      })
    ) {
      useUpdateStore.getState().setUpdating();
      scheduleReload(true);
    }
  });

  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    const data = event.data as { type?: string; buildId?: string; version?: string } | undefined;
    if (data?.type === 'SW_ACTIVATED' && isBuildMismatch(currentBuildId, data.buildId)) {
      detectedRemoteVersion = data.version ?? detectedRemoteVersion;
      detectedRemoteBuildId = data.buildId ?? detectedRemoteBuildId;
      useUpdateStore.getState().setUpdating();
      scheduleReload(true);
    }
  });

  registerSW({
    immediate: true,
    onNeedRefresh() {
      void runUpdateFlow(false);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      activeRegistration = registration;

      // Immediately apply automatically if an updated worker is already waiting
      if (registration.waiting && navigator.serviceWorker.controller) {
        void runUpdateFlow(false);
      }

      // Show "جارٍ تحميل التحديث..." while a new SW installs, then activate automatically
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        if (navigator.serviceWorker.controller) {
          useUpdateStore.getState().setDownloading(detectedRemoteVersion);
        }
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            void runUpdateFlow(false);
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
