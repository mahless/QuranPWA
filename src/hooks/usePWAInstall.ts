import { useCallback, useEffect, useState } from 'react';
import { isIOSUserAgent, isStandaloneDisplay } from '../utils/pwaUtils';
import { syncOfflineAssets } from '../utils/offlineCache';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);

  useEffect(() => {
    const matchMediaStandalone =
      typeof window !== 'undefined' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const navigatorStandalone =
      typeof window !== 'undefined' &&
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(isStandaloneDisplay({ matchMediaStandalone, navigatorStandalone }));
    setIsIOS(typeof window !== 'undefined' && isIOSUserAgent(window.navigator.userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      void syncOfflineAssets({ reason: 'install', force: true });
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const prepareOfflineAssets = useCallback(async () => {
    setIsSyncingOffline(true);
    try {
      await syncOfflineAssets({ reason: 'install', force: true });
    } finally {
      setIsSyncingOffline(false);
    }
  }, []);

  const install = async (): Promise<boolean> => {
    // Kick off asset download right on click while keeping user gesture intact for prompt()
    const offlineWarmup = prepareOfflineAssets();

    if (!deferredPrompt) {
      await offlineWarmup;
      return false;
    }

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      await offlineWarmup;
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isSyncingOffline,
    install,
    prepareOfflineAssets,
  };
}
