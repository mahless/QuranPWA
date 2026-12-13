import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateWaitingServiceWorker,
  shouldCheckForAppUpdate,
  shouldReloadOnControllerChange,
} from './pwaUpdate';

test('shouldCheckForAppUpdate skips offline state and throttles rapid foreground switches', () => {
  assert.equal(shouldCheckForAppUpdate(1000, 0, false), false);
  assert.equal(shouldCheckForAppUpdate(1000, 0, true), true);
  assert.equal(shouldCheckForAppUpdate(10_000, 5_000, true, 15_000), false);
  assert.equal(shouldCheckForAppUpdate(20_000, 5_000, true, 15_000), true);
});

test('shouldReloadOnControllerChange reloads only for returning controlled sessions outside cooldown', () => {
  // First-ever installation has no prior controller -> no extra reload
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerBeforeRegister: false,
      nowMs: 50_000,
      lastReloadMs: 0,
    }),
    false
  );

  // Returning user with an older SW controller -> reload once
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerBeforeRegister: true,
      nowMs: 50_000,
      lastReloadMs: 0,
    }),
    true
  );

  // Guard against reload loop within cooldown
  assert.equal(
    shouldReloadOnControllerChange({
      hadControllerBeforeRegister: true,
      nowMs: 55_000,
      lastReloadMs: 50_000,
      cooldownMs: 10_000,
    }),
    false
  );
});

test('activateWaitingServiceWorker posts SKIP_WAITING when a waiting worker exists', () => {
  const messages: unknown[] = [];
  const sent = activateWaitingServiceWorker({
    waiting: {
      postMessage: (msg) => messages.push(msg),
    },
  });

  assert.equal(sent, true);
  assert.deepEqual(messages, [{ type: 'SKIP_WAITING' }]);
  assert.equal(activateWaitingServiceWorker({ waiting: null }), false);
});
