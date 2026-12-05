import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidTimeHHMM,
  isValidTimezone,
  isValidPushEndpoint,
  validatePushSubscriptionPayload,
  getLocalClockInTimezone,
  shouldSendPushNow,
} from './pushUtils';

test('isValidTimeHHMM and isValidTimezone validate formats strictly', () => {
  assert.equal(isValidTimeHHMM('00:00'), true);
  assert.equal(isValidTimeHHMM('20:30'), true);
  assert.equal(isValidTimeHHMM('24:00'), false);
  assert.equal(isValidTimeHHMM('9:05'), false);
  assert.equal(isValidTimeHHMM(null), false);

  assert.equal(isValidTimezone('Africa/Cairo'), true);
  assert.equal(isValidTimezone('Asia/Riyadh'), true);
  assert.equal(isValidTimezone('Invalid/Zone'), false);
  assert.equal(isValidTimezone(''), false);
});

test('isValidPushEndpoint enforces https and rejects private/loopback SSRF targets', () => {
  assert.equal(
    isValidPushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'),
    true
  );
  assert.equal(
    isValidPushEndpoint('https://web.push.apple.com/QABCD123'),
    true
  );
  assert.equal(isValidPushEndpoint('http://fcm.googleapis.com/send'), false);
  assert.equal(isValidPushEndpoint('https://127.0.0.1/send'), false);
  assert.equal(isValidPushEndpoint('https://localhost:3000/send'), false);
  assert.equal(isValidPushEndpoint('https://192.168.1.10/send'), false);
  assert.equal(isValidPushEndpoint('https://169.254.169.254/latest'), false);
});

test('validatePushSubscriptionPayload validates and normalizes incoming payloads', () => {
  const valid = validatePushSubscriptionPayload({
    subscription: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/sampleToken123',
      expirationTime: null,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
    },
    enabled: true,
    time: '05:15',
    timezone: 'Asia/Riyadh',
  });

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.time, '05:15');
    assert.equal(valid.timezone, 'Asia/Riyadh');
    assert.equal(valid.enabled, true);
  }

  const badKeys = validatePushSubscriptionPayload({
    subscription: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/sampleToken123',
      keys: { p256dh: 'bad', auth: '' },
    },
  });
  assert.equal(badKeys.ok, false);
});

test('shouldSendPushNow fires once per local day inside the target minute window', () => {
  // 2026-12-05T17:00:30Z is 20:00:30 in Asia/Riyadh (UTC+3)
  const atTarget = new Date('2026-12-05T17:00:30Z');
  const clock = getLocalClockInTimezone(atTarget, 'Asia/Riyadh');
  assert.deepEqual(clock, { dateKey: '2026-12-05', hours: 20, minutes: 0 });

  const due = shouldSendPushNow(
    {
      enabled: true,
      time: '20:00',
      timezone: 'Asia/Riyadh',
      lastSentDate: null,
    },
    atTarget
  );
  assert.deepEqual(due, { send: true, dateKey: '2026-12-05' });

  // Already sent today -> should NOT send again
  const alreadySent = shouldSendPushNow(
    {
      enabled: true,
      time: '20:00',
      timezone: 'Asia/Riyadh',
      lastSentDate: '2026-12-05',
    },
    atTarget
  );
  assert.equal(alreadySent.send, false);

  // Outside window (20:04 -> +4 min) -> should NOT send
  const outsideWindow = shouldSendPushNow(
    {
      enabled: true,
      time: '20:00',
      timezone: 'Asia/Riyadh',
      lastSentDate: null,
    },
    new Date('2026-12-05T17:04:00Z')
  );
  assert.equal(outsideWindow.send, false);
});
