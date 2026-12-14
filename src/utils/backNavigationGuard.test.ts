import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBootstrapPlan,
  computeRouteSyncPlan,
  computeModalPushPlan,
  shouldCloseModalOnPopState,
  shouldShowExitPromptOnPopState,
  computeGoHomePlan,
  getExitToastBottomClass,
  getGuardRole,
  getHistoryIndex,
  getModalStack,
  makeGuardHistoryState,
} from './backNavigationGuard';

test('makeGuardHistoryState stores role at top-level and inside usr for React Router compatibility', () => {
  const exitState = makeGuardHistoryState('exit_base', 0);
  const guardState = makeGuardHistoryState('home_guard', 1);

  assert.equal(getGuardRole(exitState), 'exit_base');
  assert.equal(getGuardRole(guardState), 'home_guard');
  assert.equal(getGuardRole({ usr: { __appGuardRole: 'exit_base' } }), 'exit_base');
  assert.equal(getGuardRole(null), null);
  assert.equal(getHistoryIndex(guardState, 0), 1);
  assert.equal(getHistoryIndex(null, 5), 5);
});

test('computeBootstrapPlan initializes exit_base + home_guard pair on fresh launch at /', () => {
  const plan = computeBootstrapPlan({
    pathname: '/',
    state: null,
    persistedExitBaseIdx: null,
    persistedHomeGuardIdx: null,
  });

  assert.deepEqual(plan, {
    action: 'init_home_pair',
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });
});

test('computeBootstrapPlan re-arms home_guard if page was refreshed while on exit_base', () => {
  const plan = computeBootstrapPlan({
    pathname: '/',
    state: makeGuardHistoryState('exit_base', 0),
    persistedExitBaseIdx: 0,
    persistedHomeGuardIdx: 1,
  });

  assert.deepEqual(plan, {
    action: 'push_home_guard',
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });
});

test('computeBootstrapPlan is noop when already on home_guard', () => {
  const plan = computeBootstrapPlan({
    pathname: '/',
    state: makeGuardHistoryState('home_guard', 1),
    persistedExitBaseIdx: 0,
    persistedHomeGuardIdx: 1,
  });

  assert.deepEqual(plan, {
    action: 'noop',
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });
});

test('computeBootstrapPlan initializes deep link with exit_base and home_guard underneath', () => {
  const plan = computeBootstrapPlan({
    pathname: '/bookmarks',
    search: '?tab=hadith',
    hash: '#top',
    state: { usr: { from: 'shortcut' }, key: 'k1', idx: 0 },
    persistedExitBaseIdx: null,
    persistedHomeGuardIdx: null,
  });

  assert.deepEqual(plan, {
    action: 'init_deep_link',
    exitBaseIdx: 0,
    homeGuardIdx: 1,
    originalUrl: '/bookmarks?tab=hadith#top',
    originalKey: 'k1',
    originalUsr: { from: 'shortcut' },
  });
});

test('computeBootstrapPlan preserves existing guard when reloading a sub-route above home_guard', () => {
  const plan = computeBootstrapPlan({
    pathname: '/bookmarks',
    state: { usr: null, key: 'bm', idx: 2 },
    persistedExitBaseIdx: 0,
    persistedHomeGuardIdx: 1,
  });

  assert.deepEqual(plan, {
    action: 'noop',
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });
});

test('computeRouteSyncPlan stays idle when popping from home_guard to exit_base (1st back = no action)', () => {
  const plan = computeRouteSyncPlan({
    pathname: '/',
    state: makeGuardHistoryState('exit_base', 0),
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });

  assert.deepEqual(plan, { action: 'none' });
});

test('computeRouteSyncPlan inserts home_guard if user navigated from exit_base to a sub-route', () => {
  const plan = computeRouteSyncPlan({
    pathname: '/bookmarks',
    state: { usr: null, key: 'bm', idx: 1 },
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });

  assert.deepEqual(plan, {
    action: 'insert_home_guard_before_route',
    guardIdx: 1,
    routeIdx: 2,
  });
});

test('computeRouteSyncPlan leaves normal deep sub-routes untouched', () => {
  const plan = computeRouteSyncPlan({
    pathname: '/surahs/2',
    state: { usr: null, key: 's2', idx: 3 },
    exitBaseIdx: 0,
    homeGuardIdx: 1,
  });

  assert.deepEqual(plan, { action: 'none' });
});

test('computeModalPushPlan inserts home_guard first when opening a modal while on exit_base', () => {
  const plan = computeModalPushPlan({
    currentState: makeGuardHistoryState('exit_base', 0),
    modalId: 'settings',
    token: 'settings_1',
    exitBaseIdx: 0,
  });

  assert.equal(plan.needsHomeGuardPush, true);
  assert.equal(plan.homeGuardState?.idx, 1);
  assert.equal(getGuardRole(plan.homeGuardState), 'home_guard');
  assert.equal(plan.modalState.idx, 2);
  assert.deepEqual(plan.modalState.modalStack, ['settings_1']);
});

test('nested modals only close the top-most popped modal on popstate', () => {
  const firstModalPlan = computeModalPushPlan({
    currentState: makeGuardHistoryState('home_guard', 1),
    modalId: 'settings',
    token: 'settings_1',
    exitBaseIdx: 0,
  });

  const nestedModalPlan = computeModalPushPlan({
    currentState: firstModalPlan.modalState,
    modalId: 'ios_install_guide',
    token: 'ios_install_guide_2',
    exitBaseIdx: 0,
  });

  assert.deepEqual(getModalStack(nestedModalPlan.modalState), [
    'settings_1',
    'ios_install_guide_2',
  ]);
  assert.equal(nestedModalPlan.modalState.idx, 3);

  // Back once pops nestedModal -> state is firstModalPlan.modalState
  assert.equal(shouldCloseModalOnPopState(firstModalPlan.modalState, 'ios_install_guide_2'), true);
  assert.equal(shouldCloseModalOnPopState(firstModalPlan.modalState, 'settings_1'), false);

  // Back again pops firstModal -> state is home_guard
  const homeGuard = makeGuardHistoryState('home_guard', 1);
  assert.equal(shouldCloseModalOnPopState(homeGuard, 'settings_1'), true);
});

test('computeGoHomePlan unwinds history back to home_guard instead of stacking / on top of sub-pages', () => {
  assert.deepEqual(
    computeGoHomePlan({ pathname: '/', currentIdx: 1, homeGuardIdx: 1 }),
    { action: 'scroll_top' }
  );

  assert.deepEqual(
    computeGoHomePlan({ pathname: '/search', currentIdx: 3, homeGuardIdx: 1, historyLength: 5 }),
    { action: 'history_go', delta: -2 }
  );

  assert.deepEqual(
    computeGoHomePlan({ pathname: '/library', currentIdx: 5, homeGuardIdx: 1, historyLength: 4 }),
    { action: 'navigate_replace' }
  );

  assert.deepEqual(
    computeGoHomePlan({ pathname: '/bookmarks', currentIdx: 0, homeGuardIdx: 1 }),
    { action: 'navigate_replace' }
  );
});

test('shouldShowExitPromptOnPopState returns true only when popping onto exit_base on Home with no open modal', () => {
  assert.equal(
    shouldShowExitPromptOnPopState({
      pathname: '/',
      state: makeGuardHistoryState('exit_base', 0),
      hasOpenModal: false,
    }),
    true
  );

  assert.equal(
    shouldShowExitPromptOnPopState({
      pathname: '/',
      state: makeGuardHistoryState('home_guard', 1),
      hasOpenModal: false,
    }),
    false
  );

  assert.equal(
    shouldShowExitPromptOnPopState({
      pathname: '/bookmarks',
      state: makeGuardHistoryState('exit_base', 0),
      hasOpenModal: false,
    }),
    false
  );

  assert.equal(
    shouldShowExitPromptOnPopState({
      pathname: '/',
      state: makeGuardHistoryState('exit_base', 0),
      hasOpenModal: true,
    }),
    false
  );
});

test('getExitToastBottomClass avoids overlapping offline and floating install banners', () => {
  assert.equal(
    getExitToastBottomClass({ isOfflineBannerVisible: false, isFloatingInstallVisible: false }),
    'bottom-[calc(6.25rem+env(safe-area-inset-bottom))]'
  );
  assert.equal(
    getExitToastBottomClass({ isOfflineBannerVisible: true, isFloatingInstallVisible: false }),
    'bottom-[calc(9.25rem+env(safe-area-inset-bottom))]'
  );
  assert.equal(
    getExitToastBottomClass({ isOfflineBannerVisible: false, isFloatingInstallVisible: true }),
    'bottom-[calc(10.5rem+env(safe-area-inset-bottom))]'
  );
  assert.equal(
    getExitToastBottomClass({ isOfflineBannerVisible: true, isFloatingInstallVisible: true }),
    'bottom-[calc(14rem+env(safe-area-inset-bottom))]'
  );
});

