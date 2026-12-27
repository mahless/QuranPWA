export const READING_ROUTE_PREFIXES = [
  '/surahs/',
  '/stories/',
  '/rulings',
  '/heart-message',
  '/library/azkar/',
  '/library/best-dhikr',
  '/library/hadith',
  '/library/static-tafsirs',
  '/library/ruqyah',
  '/library/prophet-muhammad',
] as const;

export interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void, options?: { once?: boolean }) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

export interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Checks whether the current browser environment exposes the Screen Wake Lock API.
 */
export function isWakeLockSupported(nav?: NavigatorWithWakeLock | null): boolean {
  return Boolean(nav && nav.wakeLock && typeof nav.wakeLock.request === 'function');
}

/**
 * Normalizes a route pathname (strips query/hash and collapses trailing slashes except root)
 * and checks whether it corresponds to a reading screen.
 */
export function isReadingRoute(pathname: string): boolean {
  if (!pathname) return false;
  const cleaned = pathname.split(/[?#]/)[0].trim();
  if (!cleaned || cleaned === '/') return false;

  return READING_ROUTE_PREFIXES.some((prefix) => {
    if (prefix.endsWith('/')) {
      return cleaned.startsWith(prefix) && cleaned.length > prefix.length;
    }
    return cleaned === prefix || cleaned.startsWith(`${prefix}/`);
  });
}

/**
 * Determines whether a Screen Wake Lock should currently be held.
 */
export function shouldHoldWakeLock(params: {
  enabled: boolean;
  pathname: string;
  visibilityState: string;
}): boolean {
  if (!params.enabled) return false;
  if (params.visibilityState !== 'visible') return false;
  return isReadingRoute(params.pathname);
}
