export interface StoredPushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushRecord {
  subscription: StoredPushSubscriptionPayload;
  enabled: boolean;
  time: string;
  timezone: string;
  lastSentDate: string | null;
  updatedAt: string;
}

export interface LocalClock {
  dateKey: string;
  hours: number;
  minutes: number;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const BASE64_URL_RE = /^[A-Za-z0-9_-]{8,}$/;

export const isValidTimeHHMM = (value: unknown): value is string =>
  typeof value === 'string' && TIME_RE.test(value.trim());

export const isValidTimezone = (tz: unknown): tz is string => {
  if (typeof tz !== 'string' || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() });
    return true;
  } catch {
    return false;
  }
};

const isBlockedPushHost = (hostname: string): boolean => {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(lower) || /^192\.168\./.test(lower) || /^169\.254\./.test(lower)) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(lower)) {
    return true;
  }
  return false;
};

export const isValidPushEndpoint = (endpoint: unknown): endpoint is string => {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) return false;
  try {
    const parsed = new URL(endpoint);
    if (parsed.protocol !== 'https:') return false;
    if (isBlockedPushHost(parsed.hostname)) return false;
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
};

export const validatePushSubscriptionPayload = (
  body: unknown
):
  | {
      ok: true;
      subscription: StoredPushSubscriptionPayload;
      enabled: boolean;
      time: string;
      timezone: string;
    }
  | { ok: false; error: string } => {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body' };
  }

  const record = body as Record<string, unknown>;
  const sub = record.subscription as Record<string, unknown> | undefined;

  if (!sub || typeof sub !== 'object') {
    return { ok: false, error: 'Missing push subscription' };
  }

  if (!isValidPushEndpoint(sub.endpoint)) {
    return { ok: false, error: 'Invalid push endpoint URL' };
  }

  const keys = sub.keys as Record<string, unknown> | undefined;
  if (
    !keys ||
    typeof keys.p256dh !== 'string' ||
    typeof keys.auth !== 'string' ||
    !BASE64_URL_RE.test(keys.p256dh) ||
    !BASE64_URL_RE.test(keys.auth)
  ) {
    return { ok: false, error: 'Invalid push encryption keys' };
  }

  const time = isValidTimeHHMM(record.time) ? record.time.trim() : '20:00';
  const timezone = isValidTimezone(record.timezone) ? record.timezone.trim() : 'UTC';
  const enabled = typeof record.enabled === 'boolean' ? record.enabled : true;

  return {
    ok: true,
    subscription: {
      endpoint: sub.endpoint,
      expirationTime:
        typeof sub.expirationTime === 'number' ? sub.expirationTime : null,
      keys: {
        p256dh: keys.p256dh,
        auth: keys.auth,
      },
    },
    enabled,
    time,
    timezone,
  };
};

export const getLocalClockInTimezone = (
  date: Date,
  timezone: string
): LocalClock => {
  const safeTz = isValidTimezone(timezone) ? timezone : 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const map = new Map(parts.map((p) => [p.type, p.value]));
    const year = map.get('year') || String(date.getUTCFullYear());
    const month = map.get('month') || String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = map.get('day') || String(date.getUTCDate()).padStart(2, '0');
    const rawHour = Number(map.get('hour') || '0');
    const hours = Number.isFinite(rawHour) ? rawHour % 24 : 0;
    const rawMin = Number(map.get('minute') || '0');
    const minutes = Number.isFinite(rawMin) ? rawMin % 60 : 0;

    return {
      dateKey: `${year}-${month}-${day}`,
      hours,
      minutes,
    };
  } catch {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return {
      dateKey: `${year}-${month}-${day}`,
      hours: date.getHours(),
      minutes: date.getMinutes(),
    };
  }
};

export const shouldSendPushNow = (
  record: Pick<PushRecord, 'enabled' | 'time' | 'timezone' | 'lastSentDate'>,
  now: Date = new Date()
): { send: boolean; dateKey: string } => {
  if (!record.enabled || !isValidTimeHHMM(record.time)) {
    return { send: false, dateKey: '' };
  }

  const clock = getLocalClockInTimezone(now, record.timezone);
  if (record.lastSentDate === clock.dateKey) {
    return { send: false, dateKey: clock.dateKey };
  }

  const [targetHours, targetMinutes] = record.time.split(':').map(Number);
  const targetTotal = targetHours * 60 + targetMinutes;
  const currentTotal = clock.hours * 60 + clock.minutes;

  const isWithinWindow = currentTotal >= targetTotal && currentTotal <= targetTotal + 2;
  return { send: isWithinWindow, dateKey: clock.dateKey };
};

export const urlBase64ToUint8Array = (base64String: string): Uint8Array => {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};
