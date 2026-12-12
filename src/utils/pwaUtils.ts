export function isIOSUserAgent(userAgent: string): boolean {
  return /iphone|ipad|ipod/i.test(userAgent);
}

export function isStandaloneDisplay(options: {
  matchMediaStandalone: boolean;
  navigatorStandalone?: boolean;
}): boolean {
  return options.matchMediaStandalone || options.navigatorStandalone === true;
}

export function readWithLegacyMigration(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  key: string
): string | null {
  try {
    const current = storage.getItem(key);
    if (current) return current;

    const legacy = storage.getItem(`CapacitorStorage.${key}`);
    if (legacy) {
      storage.setItem(key, legacy);
      return legacy;
    }
    return null;
  } catch {
    return null;
  }
}

export type OfflineDisplayState = 'hidden' | 'banner' | 'header_icon';

export function resolveOfflineDisplayState(options: {
  isOnline: boolean;
  isBannerDismissed: boolean;
}): OfflineDisplayState {
  if (options.isOnline) {
    return 'hidden';
  }
  return options.isBannerDismissed ? 'header_icon' : 'banner';
}

export function shouldShowFloatingInstallBanner(options: {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  isDismissed: boolean;
  hasOpenModal: boolean;
}): boolean {
  if (options.isInstalled || options.isDismissed || options.hasOpenModal) {
    return false;
  }
  return options.isInstallable || options.isIOS;
}
