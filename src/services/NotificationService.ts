import { useStore } from '../store/useStore';
import { getLocalDateKey } from '../utils/arabicUtils';

const LAST_NOTIFIED_DATE_KEY = 'dalel_last_notified_date';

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

  public getPermissionStatus(): NotificationPermission | 'unsupported' {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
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
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration) {
          await registration.showNotification(title, options);
          return;
        }
      }
      new Notification(title, options);
    } catch {
      // Ignore browser-specific notification display errors
    }
  }

  public async updateSchedule(shouldRequestPermission = true): Promise<void> {
    await this.cancelAll();

    const { notificationsEnabled, notificationTime } = useStore.getState();
    if (!notificationsEnabled || !this.isSupported()) return;

    if (Notification.permission !== 'granted') {
      if (!shouldRequestPermission) return;
      const granted = await this.requestPermissions();
      if (!granted) return;
    }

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
  }

  public async cancelAll(): Promise<void> {
    if (this.checkIntervalId !== null) {
      window.clearInterval(this.checkIntervalId);
      this.checkIntervalId = null;
    }
  }
}

export const notificationService = NotificationService.getInstance();
