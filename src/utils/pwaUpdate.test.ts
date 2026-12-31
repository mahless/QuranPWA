import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERIODIC_UPDATE_INTERVAL_MS,
  activateWaitingServiceWorker,
  canTriggerSafeReload,
  getAppVersion,
  isBuildMismatch,
  isChunkLoadErrorMessage,
  shouldAutoReloadForBuild,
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

test('isBuildMismatch detects stale client builds while ignoring dev or missing IDs', () => {
  assert.equal(isBuildMismatch('build-1', 'build-2'), true);
  assert.equal(isBuildMismatch('build-1', 'build-1'), false);
  assert.equal(isBuildMismatch('dev', 'build-2'), false);
  assert.equal(isBuildMismatch('', 'build-2'), false);
  assert.equal(isBuildMismatch('build-1', undefined), false);
});

test('isChunkLoadErrorMessage recognizes dynamic import, MIME fallback, and preload failures', () => {
  assert.equal(isChunkLoadErrorMessage(new Error('Failed to fetch dynamically imported module: /assets/Azkar-123.js')), true);
  assert.equal(
    isChunkLoadErrorMessage('Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html".'),
    true
  );
  assert.equal(isChunkLoadErrorMessage(new Error('Importing a module script failed.')), true);
  assert.equal(isChunkLoadErrorMessage(new Error('Unable to preload CSS for /assets/Azkar.css')), true);
  assert.equal(isChunkLoadErrorMessage(new Error('Regular runtime validation error')), false);
});

test('canTriggerSafeReload respects cooldown window cleanly', () => {
  assert.equal(canTriggerSafeReload(20_000, 0, 10_000), true);
  assert.equal(canTriggerSafeReload(20_000, 15_000, 10_000), false);
  assert.equal(canTriggerSafeReload(26_000, 15_000, 10_000), true);
});

test('shouldAutoReloadForBuild prevents repeat reload for the same buildId while allowing new builds', () => {
  assert.equal(
    shouldAutoReloadForBuild({
      remoteBuildId: 'build-2',
      lastReloadedBuildId: null,
      nowMs: 20_000,
      lastReloadMs: 0,
    }),
    true
  );
  assert.equal(
    shouldAutoReloadForBuild({
      remoteBuildId: 'build-2',
      lastReloadedBuildId: 'build-2',
      nowMs: 99_000,
      lastReloadMs: 0,
    }),
    false
  );
  assert.equal(
    shouldAutoReloadForBuild({
      remoteBuildId: 'build-3',
      lastReloadedBuildId: 'build-2',
      nowMs: 50_000,
      lastReloadMs: 10_000,
    }),
    true
  );
});

test('PERIODIC_UPDATE_INTERVAL_MS is set to 30 minutes and getAppVersion returns semver', () => {
  assert.equal(PERIODIC_UPDATE_INTERVAL_MS, 30 * 60 * 1000);
  assert.match(getAppVersion(), /^\d+\.\d+\.\d+/);
});


