export const APP_PRESENCE_VERSION = '2.1.0';
export const PRESENCE_SCHEMA_VERSION = '2';
export const DEVICE_ID_STORAGE_KEY = 'app_user_device_id_v1';
export const LAST_PING_DAY_STORAGE_KEY = 'app_user_ping_day_v1';
export const REGISTERED_STORAGE_KEY = 'app_user_registered_v1';
export const SCHEMA_VERSION_STORAGE_KEY = 'app_user_schema_version_v1';

export const DEVICE_ID_PATTERN = /^[a-zA-Z0-9_-]{16,64}$/;
export const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface MinimalStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AppUserCreatePayload {
  deviceId: string;
  lastActiveDate: string;
  isStandalone: boolean;
  appVersion: string;
  deviceLabel: string;
}

export interface AppUserUpdatePayload {
  lastActiveDate: string;
  isStandalone: boolean;
  appVersion: string;
  deviceLabel: string;
}

export interface DeviceInfoInput {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  model?: string;
  platformName?: string;
}

export function createDeviceId(): string {
  const rawUuid =
    typeof globalThis !== 'undefined' &&
    globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;

  const candidate = `u_${rawUuid}`.slice(0, 40);
  return DEVICE_ID_PATTERN.test(candidate)
    ? candidate
    : `u_${Date.now().toString(36)}_fallback_device`;
}

export function getOrCreateDeviceId(storage?: MinimalStorage | null): string {
  if (!storage) {
    return createDeviceId();
  }

  try {
    const existing = storage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && DEVICE_ID_PATTERN.test(existing)) {
      return existing;
    }

    const created = createDeviceId();
    storage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return createDeviceId();
  }
}

export function shouldSendDailyPresencePing(params: {
  isOnline: boolean;
  lastPingDay: string | null;
  todayKey: string;
  deviceId: string;
  schemaVersion?: string | null;
}): boolean {
  const { isOnline, lastPingDay, todayKey, deviceId, schemaVersion } = params;
  if (!isOnline) return false;
  if (!DEVICE_ID_PATTERN.test(deviceId)) return false;
  if (!DATE_KEY_PATTERN.test(todayKey)) return false;
  if (schemaVersion !== PRESENCE_SCHEMA_VERSION) return true;
  return lastPingDay !== todayKey;
}

export function sanitizeAppVersion(version: string = APP_PRESENCE_VERSION): string {
  const trimmed = (version || '').trim().slice(0, 24);
  return trimmed.length >= 1 ? trimmed : '2.1.0';
}

export function sanitizeDeviceLabel(label?: string): string {
  const normalized = (label || '').replace(/\s+/g, ' ').trim().slice(0, 64);
  return normalized.length >= 1 ? normalized : 'جهاز غير محدد';
}

export function parseDeviceLabelFromInfo(input: DeviceInfoInput): string {
  const ua = input.userAgent || '';
  const maxTouchPoints = input.maxTouchPoints ?? 0;
  const highEntropyModel = (input.model || '').trim();
  const highEntropyPlatform = (input.platformName || input.platform || '').trim();

  if (highEntropyModel && highEntropyModel.toUpperCase() !== 'K') {
    const basePlatform = highEntropyPlatform || (/Android/i.test(ua) ? 'Android' : 'Mobile');
    return sanitizeDeviceLabel(`${basePlatform} · ${highEntropyModel}`);
  }

  if (/iPhone/i.test(ua)) {
    return 'iPhone (iOS)';
  }

  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && maxTouchPoints > 1)) {
    return 'iPad (iPadOS)';
  }

  if (/Android/i.test(ua)) {
    const buildMatch = /Android[^;)]*;\s*([^;)]+?)\s*(?:Build\/|\))/i.exec(ua);
    const token = buildMatch?.[1]?.trim() || '';
    if (
      token &&
      token.toUpperCase() !== 'K' &&
      !/^(?:Mobile|Tablet|wv|Linux|U)$/i.test(token)
    ) {
      return sanitizeDeviceLabel(`Android · ${token}`);
    }
    return 'Android';
  }

  if (/Windows/i.test(ua)) {
    return 'كمبيوتر (Windows)';
  }

  if (/Macintosh|Mac OS X/i.test(ua)) {
    return 'كمبيوتر (Mac)';
  }

  if (/Linux/i.test(ua)) {
    return 'كمبيوتر (Linux)';
  }

  return 'جهاز غير محدد';
}

export function buildPresenceCreatePayload(params: {
  deviceId: string;
  todayKey: string;
  isStandalone: boolean;
  appVersion?: string;
  deviceLabel?: string;
}): AppUserCreatePayload {
  return {
    deviceId: params.deviceId,
    lastActiveDate: params.todayKey,
    isStandalone: Boolean(params.isStandalone),
    appVersion: sanitizeAppVersion(params.appVersion),
    deviceLabel: sanitizeDeviceLabel(params.deviceLabel),
  };
}

export function buildPresenceUpdatePayload(params: {
  todayKey: string;
  isStandalone: boolean;
  appVersion?: string;
  deviceLabel?: string;
}): AppUserUpdatePayload {
  return {
    lastActiveDate: params.todayKey,
    isStandalone: Boolean(params.isStandalone),
    appVersion: sanitizeAppVersion(params.appVersion),
    deviceLabel: sanitizeDeviceLabel(params.deviceLabel),
  };
}
