import {
  collection,
  doc,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, testConnection } from '../firebase';
import { getLocalDateKey } from '../utils/arabicUtils';
import {
  APP_PRESENCE_VERSION,
  buildPresenceCreatePayload,
  buildPresenceUpdatePayload,
  getOrCreateDeviceId,
  LAST_PING_DAY_STORAGE_KEY,
  parseDeviceLabelFromInfo,
  PRESENCE_SCHEMA_VERSION,
  REGISTERED_STORAGE_KEY,
  SCHEMA_VERSION_STORAGE_KEY,
  shouldSendDailyPresencePing,
} from '../utils/userPresenceUtils';

const COLLECTION_NAME = 'app_users';

function detectStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return Boolean(mediaMatch || iosStandalone);
}

interface NavigatorUAData {
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string; platform?: string }>;
}

async function resolveClientDeviceLabel(): Promise<string> {
  if (typeof navigator === 'undefined') return 'جهاز غير محدد';

  const nav = navigator as Navigator & { userAgentData?: NavigatorUAData };
  let model = '';
  let platformName = nav.userAgentData?.platform || '';

  if (nav.userAgentData?.getHighEntropyValues) {
    try {
      const highEntropy = await Promise.race([
        nav.userAgentData.getHighEntropyValues(['model', 'platform']),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 250)),
      ]);
      if (highEntropy) {
        model = highEntropy.model || '';
        platformName = highEntropy.platform || platformName;
      }
    } catch {
      // Ignore high-entropy UA denial
    }
  }

  return parseDeviceLabelFromInfo({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
    model,
    platformName,
  });
}

let inFlightPresencePromise: Promise<void> | null = null;

/**
 * Registers or refreshes anonymous daily device presence in Firestore.
 * Runs at most once per calendar day per device, strictly non-blocking.
 */
export async function syncDailyUserPresence(): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  if (!navigator.onLine) return;

  const storage = window.localStorage;
  const deviceId = getOrCreateDeviceId(storage);
  const todayKey = getLocalDateKey();
  const lastPingDay = storage.getItem(LAST_PING_DAY_STORAGE_KEY);
  const schemaVersion = storage.getItem(SCHEMA_VERSION_STORAGE_KEY);

  if (
    !shouldSendDailyPresencePing({
      isOnline: navigator.onLine,
      lastPingDay,
      todayKey,
      deviceId,
      schemaVersion,
    })
  ) {
    return;
  }

  if (inFlightPresencePromise) {
    return inFlightPresencePromise;
  }

  inFlightPresencePromise = (async () => {
    await testConnection();

    const docPath = `${COLLECTION_NAME}/${deviceId}`;
    const docRef = doc(db, COLLECTION_NAME, deviceId);
    const isStandalone = detectStandaloneMode();
    const deviceLabel = await resolveClientDeviceLabel();
    const isAlreadyRegistered = storage.getItem(REGISTERED_STORAGE_KEY) === '1';

    if (isAlreadyRegistered) {
      const updatePayload = buildPresenceUpdatePayload({
        todayKey,
        isStandalone,
        appVersion: APP_PRESENCE_VERSION,
        deviceLabel,
      });

      try {
        await updateDoc(docRef, {
          ...updatePayload,
          lastSeenAt: serverTimestamp(),
        });
        storage.setItem(LAST_PING_DAY_STORAGE_KEY, todayKey);
        storage.setItem(SCHEMA_VERSION_STORAGE_KEY, PRESENCE_SCHEMA_VERSION);
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const isNotFound =
          message.includes('No document to update') || message.includes('not-found');

        if (!isNotFound) {
          handleFirestoreError(error, OperationType.UPDATE, docPath);
        }
      }
    }

    const createPayload = buildPresenceCreatePayload({
      deviceId,
      todayKey,
      isStandalone,
      appVersion: APP_PRESENCE_VERSION,
      deviceLabel,
    });

    try {
      await setDoc(docRef, {
        ...createPayload,
        firstSeenAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
      storage.setItem(REGISTERED_STORAGE_KEY, '1');
      storage.setItem(LAST_PING_DAY_STORAGE_KEY, todayKey);
      storage.setItem(SCHEMA_VERSION_STORAGE_KEY, PRESENCE_SCHEMA_VERSION);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  })().finally(() => {
    inFlightPresencePromise = null;
  });

  return inFlightPresencePromise;
}

/**
 * Safe fire-and-forget wrapper that never disrupts Quran reading or offline usage.
 */
export async function syncDailyUserPresenceSafe(): Promise<void> {
  try {
    await syncDailyUserPresence();
  } catch {
    // Intentionally swallow background analytics errors so normal app UX is never disrupted
  }
}

export interface RecentDeviceActivity {
  id: string;
  deviceLabel: string;
  lastActiveDate: string;
  isStandalone: boolean;
  appVersion: string;
  lastSeenLabel: string;
}

export interface AdminUserStats {
  totalUsers: number;
  activeToday: number;
  installedPwaUsers: number;
  todayKey: string;
  recentDevices: RecentDeviceActivity[];
}

export async function fetchAdminUserStats(): Promise<AdminUserStats> {
  const todayKey = getLocalDateKey();
  const usersRef = collection(db, COLLECTION_NAME);

  try {
    const [totalSnap, todaySnap, pwaSnap, recentSnap] = await Promise.all([
      getCountFromServer(usersRef),
      getCountFromServer(query(usersRef, where('lastActiveDate', '==', todayKey))),
      getCountFromServer(query(usersRef, where('isStandalone', '==', true))),
      getDocs(query(usersRef, orderBy('lastSeenAt', 'desc'), limit(15))),
    ]);

    const recentDevices: RecentDeviceActivity[] = recentSnap.docs.map((snap) => {
      const data = snap.data() as {
        deviceLabel?: string;
        lastActiveDate?: string;
        isStandalone?: boolean;
        appVersion?: string;
        lastSeenAt?: Timestamp;
      };
      const dateObj = data.lastSeenAt instanceof Timestamp ? data.lastSeenAt.toDate() : null;
      return {
        id: snap.id.slice(0, 8),
        deviceLabel: data.deviceLabel || 'جهاز غير محدد',
        lastActiveDate: data.lastActiveDate || todayKey,
        isStandalone: Boolean(data.isStandalone),
        appVersion: data.appVersion || '-',
        lastSeenLabel: dateObj
          ? dateObj.toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short' })
          : data.lastActiveDate || '-',
      };
    });

    return {
      totalUsers: totalSnap.data().count,
      activeToday: todaySnap.data().count,
      installedPwaUsers: pwaSnap.data().count,
      todayKey,
      recentDevices,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}
