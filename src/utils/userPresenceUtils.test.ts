import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPresenceCreatePayload,
  buildPresenceUpdatePayload,
  createDeviceId,
  DEVICE_ID_PATTERN,
  DEVICE_ID_STORAGE_KEY,
  getOrCreateDeviceId,
  parseDeviceLabelFromInfo,
  PRESENCE_SCHEMA_VERSION,
  sanitizeAppVersion,
  shouldSendDailyPresencePing,
} from './userPresenceUtils';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('createDeviceId always generates valid Firestore-safe 16..64 char IDs', () => {
  for (let i = 0; i < 20; i++) {
    const id = createDeviceId();
    assert.equal(DEVICE_ID_PATTERN.test(id), true, `Invalid deviceId: ${id}`);
  }
});

test('getOrCreateDeviceId reuses valid stored ID and replaces corrupted/missing ones', () => {
  const storage = createMemoryStorage();
  const id1 = getOrCreateDeviceId(storage);
  assert.equal(DEVICE_ID_PATTERN.test(id1), true);
  assert.equal(storage.getItem(DEVICE_ID_STORAGE_KEY), id1);

  const id2 = getOrCreateDeviceId(storage);
  assert.equal(id2, id1);

  const badStorage = createMemoryStorage({ [DEVICE_ID_STORAGE_KEY]: 'short' });
  const id3 = getOrCreateDeviceId(badStorage);
  assert.notEqual(id3, 'short');
  assert.equal(DEVICE_ID_PATTERN.test(id3), true);
});

test('shouldSendDailyPresencePing enforces online status, valid IDs, schema version, and max 1 ping per day', () => {
  const validId = 'u_1234567890abcdef1234';

  assert.equal(
    shouldSendDailyPresencePing({
      isOnline: false,
      lastPingDay: null,
      todayKey: '2026-12-17',
      deviceId: validId,
      schemaVersion: PRESENCE_SCHEMA_VERSION,
    }),
    false
  );

  assert.equal(
    shouldSendDailyPresencePing({
      isOnline: true,
      lastPingDay: '2026-12-17',
      todayKey: '2026-12-17',
      deviceId: validId,
      schemaVersion: PRESENCE_SCHEMA_VERSION,
    }),
    false
  );

  // Older schema version triggers a one-time refresh even on same day
  assert.equal(
    shouldSendDailyPresencePing({
      isOnline: true,
      lastPingDay: '2026-12-17',
      todayKey: '2026-12-17',
      deviceId: validId,
      schemaVersion: null,
    }),
    true
  );

  assert.equal(
    shouldSendDailyPresencePing({
      isOnline: true,
      lastPingDay: '2026-12-16',
      todayKey: '2026-12-17',
      deviceId: validId,
      schemaVersion: PRESENCE_SCHEMA_VERSION,
    }),
    true
  );

  assert.equal(
    shouldSendDailyPresencePing({
      isOnline: true,
      lastPingDay: null,
      todayKey: 'bad-date',
      deviceId: validId,
      schemaVersion: PRESENCE_SCHEMA_VERSION,
    }),
    false
  );
});

test('parseDeviceLabelFromInfo detects iPhone, iPad, Android models, reduced-UA Android, and desktop OSes cleanly', () => {
  assert.equal(
    parseDeviceLabelFromInfo({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15',
    }),
    'iPhone (iOS)'
  );

  assert.equal(
    parseDeviceLabelFromInfo({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      maxTouchPoints: 5,
    }),
    'iPad (iPadOS)'
  );

  assert.equal(
    parseDeviceLabelFromInfo({
      userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
      model: 'SM-S928B',
      platformName: 'Android',
    }),
    'Android · SM-S928B'
  );

  assert.equal(
    parseDeviceLabelFromInfo({
      userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
    }),
    'Android'
  );

  assert.equal(
    parseDeviceLabelFromInfo({
      userAgent: 'Mozilla/5.0 (Linux; Android 13; Redmi Note 12 Build/TKQ1.221114.001) AppleWebKit/537.36',
    }),
    'Android · Redmi Note 12'
  );

  assert.equal(
    parseDeviceLabelFromInfo({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    }),
    'كمبيوتر (Windows)'
  );
});

test('buildPresenceCreatePayload and buildPresenceUpdatePayload conform to blueprint schema', () => {
  const deviceId = 'u_1234567890abcdef1234';
  const createPayload = buildPresenceCreatePayload({
    deviceId,
    todayKey: '2026-12-17',
    isStandalone: true,
    appVersion: '2.1.0-very-long-version-suffix-beyond-24-chars',
    deviceLabel: 'Android · Pixel 8 Pro',
  });
  assert.equal(createPayload.deviceId, deviceId);
  assert.equal(createPayload.lastActiveDate, '2026-12-17');
  assert.equal(createPayload.isStandalone, true);
  assert.equal(createPayload.deviceLabel, 'Android · Pixel 8 Pro');
  assert.ok(createPayload.appVersion.length >= 1 && createPayload.appVersion.length <= 24);

  const updatePayload = buildPresenceUpdatePayload({
    todayKey: '2026-12-18',
    isStandalone: false,
    appVersion: '   ',
    deviceLabel: '',
  });
  assert.equal(updatePayload.lastActiveDate, '2026-12-18');
  assert.equal(updatePayload.isStandalone, false);
  assert.equal(updatePayload.deviceLabel, 'جهاز غير محدد');
  assert.equal(updatePayload.appVersion, sanitizeAppVersion('   '));
});
