import { useStore } from '../store/useStore';
import { getLocalDateKey } from '../utils/arabicUtils';
import { isIOSUserAgent, isStandaloneDisplay } from '../utils/pwaUtils';
import { urlBase64ToUint8Array } from '../utils/pushUtils';

const LAST_NOTIFIED_DATE_KEY = 'dalel_last_notified_date';

export interface NotificationSyncResult {
  ok: boolean;
  mode: 'push' | 'local' | 'disabled' | 'denied' | 'ios-install-required' | 'unsupported';
  message: string;
}

class NotificationService {
  private static instance: NotificationService;
  private isInitialized = false;
  private checkIntervalId: number | null = null;

  private constructor() {}

  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  public isPushSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    );
  }

  public getPermissionStatus(): NotificationPermission | 'unsupported' {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  }

  private async getReadyRegistration(timeoutMs = 5000): Promise<ServiceWorkerRegistration | null> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    try {
      const existing = await navigator.serviceWorker.getRegistration();
      if (existing && existing.active) return existing;

      const readyPromise = navigator.serviceWorker.ready;
      const timeoutPromise = new Promise<null>((resolve) =>
        window.setTimeout(() => resolve(null), timeoutMs)
      );
      return await Promise.race([readyPromise, timeoutPromise]);
    } catch {
      return null;
    }
  }

  private async syncPushSubscription(
    enabled: boolean,
    time: string
  ): Promise<boolean> {
    if (!this.isPushSupported()) return false;

    const registration = await this.getReadyRegistration();
    if (!registration?.pushManager) return false;

    if (!enabled) {
      try {
        const existingSub = await registration.pushManager.getSubscription();
        if (existingSub) {
          await fetch('/api/push/unsubscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endpoint: existingSub.endpoint }),
          }).catch(() => {});
          await existingSub.unsubscribe().catch(() => {});
        }
      } catch {
        // Ignore unsubscribe cleanup failures
      }
      return true;
    }

    try {
      const keyRes = await fetch('/api/push/vapid-public-key');
      if (!keyRes.ok) return false;
      const { publicKey } = (await keyRes.json()) as { publicKey?: string };
      if (!publicKey) return false;

      const keyBytes = urlBase64ToUint8Array(publicKey);
      let subscription = await registration.pushManager.getSubscription();

      if (subscription) {
        const existingKeyBuf = subscription.options?.applicationServerKey;
        const existingBytes = existingKeyBuf ? new Uint8Array(existingKeyBuf) : null;
        const keysMatch =
          existingBytes !== null &&
          existingBytes.length === keyBytes.length &&
          existingBytes.every((b, idx) => b === keyBytes[idx]);

        if (!keysMatch) {
          await subscription.unsubscribe().catch(() => {});
          subscription = null;
        }
      }

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer.slice(
            keyBytes.byteOffset,
            keyBytes.byteOffset + keyBytes.byteLength
          ) as ArrayBuffer,
        });
      }

      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

      const subRes = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          enabled: true,
          time,
          timezone,
        }),
      });

      return subRes.ok;
    } catch {
      return false;
    }
  }

  public async getPushSubscriptionStatus(): Promise<'active' | 'inactive'> {
    if (!this.isPushSupported()) return 'inactive';
    const reg = await this.getReadyRegistration(1500);
    if (!reg?.pushManager) return 'inactive';
    const sub = await reg.pushManager.getSubscription().catch(() => null);
    return sub ? 'active' : 'inactive';
  }

  public async init(): Promise<void> {
    if (this.isInitialized) return;
    this.isInitialized = true;

    const { notificationsEnabled } = useStore.getState();
    if (notificationsEnabled && this.isSupported() && Notification.permission === 'granted') {
      await this.updateSchedule(false);
    } else {
      await this.cancelAll();
    }
  }

  public async requestPermissions(): Promise<boolean> {
    if (!this.isSupported()) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;

    try {
      const permission = await Notification.requestPermission();
      return permission === 'granted';
    } catch {
      return false;
    }
  }

  private async showReminderNotification(): Promise<void> {
    if (!this.isSupported() || Notification.permission !== 'granted') return;

    const title = '🌱 خذ نفساً عميقاً.. حان وقت الذكر';
    const options: NotificationOptions = {
      body: 'نوّر قلبك بورد القرآن، وأفضل الأذكار، خطوات بسيطة لأجرٍ وسكينة لا تنتهي.',
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: 'dalel-daily-reminder',
    };

    try {
      const registration = await this.getReadyRegistration(1500);
      if (registration) {
        await registration.showNotification(title, options);
        return;
      }
      new Notification(title, options);
    } catch {
      // Ignore browser-specific notification display errors
    }
  }

  public async updateSchedule(shouldRequestPermission = true): Promise<NotificationSyncResult> {
    await this.cancelAll();

    const { notificationsEnabled, notificationTime } = useStore.getState();

    if (!notificationsEnabled) {
      await this.syncPushSubscription(false, notificationTime);
      return {
        ok: true,
        mode: 'disabled',
        message: 'تم إيقاف التنبيهات اليومية.',
      };
    }

    const isIOS =
      typeof navigator !== 'undefined' && isIOSUserAgent(navigator.userAgent);
    const isStandalone =
      typeof window !== 'undefined' &&
      isStandaloneDisplay({
        matchMediaStandalone: window.matchMedia?.('(display-mode: standalone)').matches ?? false,
        navigatorStandalone: (window.navigator as Navigator & { standalone?: boolean }).standalone,
      });

    if (isIOS && !isStandalone && !this.isPushSupported()) {
      return {
        ok: false,
        mode: 'ios-install-required',
        message: 'على أجهزة آيفون وآيباد، يلزم إضافة التطبيق للشاشة الرئيسية أولاً لتصل الإشعارات والتطبيق مغلق.',
      };
    }

    if (!this.isSupported()) {
      return {
        ok: false,
        mode: 'unsupported',
        message: 'هذا المتصفح لا يدعم الإشعارات.',
      };
    }

    if (Notification.permission !== 'granted') {
      if (!shouldRequestPermission) {
        return {
          ok: false,
          mode: 'denied',
          message: 'يلزم السماح بالإشعارات لتفعيل التذكير اليومي.',
        };
      }
      const granted = await this.requestPermissions();
      if (!granted) {
        return {
          ok: false,
          mode: 'denied',
          message: 'تم رفض إذن الإشعارات. يمكنك تفعيله من إعدادات المتصفح.',
        };
      }
    }

    const pushSynced = await this.syncPushSubscription(true, notificationTime);
    if (pushSynced) {
      return {
        ok: true,
        mode: 'push',
        message: 'تم التفعيل بنجاح؛ ستصلك الإشعارات في موعدها حتى والتطبيق مغلق تماماً.',
      };
    }

    // Fallback in-app timer when Push API or network isn't currently available
    const checkAndNotify = () => {
      const state = useStore.getState();
      if (!state.notificationsEnabled || Notification.permission !== 'granted') return;

      const [targetHours, targetMinutes] = (state.notificationTime || notificationTime).split(':').map(Number);
      const now = new Date();
      const todayKey = getLocalDateKey(now);

      if (
        now.getHours() === targetHours &&
        now.getMinutes() === targetMinutes &&
        localStorage.getItem(LAST_NOTIFIED_DATE_KEY) !== todayKey
      ) {
        localStorage.setItem(LAST_NOTIFIED_DATE_KEY, todayKey);
        void this.showReminderNotification();
      }
    };

    checkAndNotify();
    this.checkIntervalId = window.setInterval(checkAndNotify, 30_000);

    return {
      ok: true,
      mode: 'local',
      message: 'تم تفعيل التذكير محلياً (يلزم الاتصال بالإنترنت وتثبيت التطبيق لوصول الإشعارات وهو مغلق).',
    };
  }

  public async sendTestNotification(): Promise<{ ok: boolean; message: string }> {
    const { notificationsEnabled } = useStore.getState();
    if (!notificationsEnabled) {
      return { ok: false, message: 'قم بتفعيل التنبيهات اليومية أولاً.' };
    }

    const syncRes = await this.updateSchedule(true);
    if (!syncRes.ok) {
      return { ok: false, message: syncRes.message };
    }

    const registration = await this.getReadyRegistration(2000);
    const subscription = await registration?.pushManager?.getSubscription().catch(() => null);

    if (subscription) {
      try {
        const res = await fetch('/api/push/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: subscription.toJSON() }),
        });
        if (res.ok) {
          return { ok: true, message: 'تم إرسال إشعار تجريبي عبر خدمة الخلفية.' };
        }
      } catch {
        // Fallback to direct SW notification
      }
    }

    if (registration && Notification.permission === 'granted') {
      await registration.showNotification('✅ تم تفعيل الإشعارات بنجاح', {
        body: 'ستصلك تنبيهات الورد القرآني والأذكار يومياً في موعدها.',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        dir: 'rtl',
        lang: 'ar',
        tag: 'dalel-test-reminder',
      });
      return { ok: true, message: 'تم عرض الإشعار التجريبي.' };
    }

    return { ok: false, message: 'تعذر إرسال الإشعار التجريبي.' };
  }

  public async cancelAll(): Promise<void> {
    if (this.checkIntervalId !== null) {
      window.clearInterval(this.checkIntervalId);
      this.checkIntervalId = null;
    }
  }
}

export const notificationService = NotificationService.getInstance();
