import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFollowAyahScrollY,
  computeFollowAyahTopOffset,
  getBottomOverlayStackClass,
  getExitToastBottomClassForDock,
  isValidRepeatRange,
  resolveBottomDockMode,
  shouldTriggerReconnectToast,
} from './floatingLayoutUtils';

test('resolveBottomDockMode resolves all four reading dock states accurately', () => {
  assert.equal(resolveBottomDockMode({ hasControls: false, isAudioOpen: false, isAudioCollapsed: false }), 'none');
  assert.equal(resolveBottomDockMode({ hasControls: true, isAudioOpen: false, isAudioCollapsed: false }), 'controls-only');
  assert.equal(resolveBottomDockMode({ hasControls: true, isAudioOpen: true, isAudioCollapsed: true }), 'side-by-side');
  assert.equal(resolveBottomDockMode({ hasControls: true, isAudioOpen: true, isAudioCollapsed: false }), 'stacked');
  assert.equal(resolveBottomDockMode({ hasControls: false, isAudioOpen: true, isAudioCollapsed: true }), 'side-by-side');
  assert.equal(resolveBottomDockMode({ hasControls: false, isAudioOpen: true, isAudioCollapsed: false }), 'stacked');
});

test('getBottomOverlayStackClass returns distinct non-overlapping clearance classes', () => {
  const noneClass = getBottomOverlayStackClass('none');
  const controlsClass = getBottomOverlayStackClass('controls-only');
  const sideClass = getBottomOverlayStackClass('side-by-side');
  const stackedClass = getBottomOverlayStackClass('stacked');

  assert.equal(noneClass, 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))]');
  assert.equal(controlsClass, 'bottom-[calc(9.55rem+env(safe-area-inset-bottom))]');
  assert.equal(sideClass, 'bottom-[calc(9.55rem+env(safe-area-inset-bottom))]');
  assert.equal(stackedClass, 'bottom-[calc(15.25rem+env(safe-area-inset-bottom))]');
});

test('shouldTriggerReconnectToast fires only when transitioning offline to online', () => {
  assert.equal(shouldTriggerReconnectToast({ wasOnline: true, isOnline: true }), false);
  assert.equal(shouldTriggerReconnectToast({ wasOnline: true, isOnline: false }), false);
  assert.equal(shouldTriggerReconnectToast({ wasOnline: false, isOnline: false }), false);
  assert.equal(shouldTriggerReconnectToast({ wasOnline: false, isOnline: true }), true);
});

test('getExitToastBottomClassForDock produces static Tailwind classes for every combination', () => {
  const modes = ['none', 'controls-only', 'side-by-side', 'stacked'] as const;
  for (const dockMode of modes) {
    for (const isOfflineBannerVisible of [false, true]) {
      for (const isFloatingInstallVisible of [false, true]) {
        for (const isUpdateBannerVisible of [false, true]) {
          const cls = getExitToastBottomClassForDock({
            dockMode,
            isOfflineBannerVisible,
            isFloatingInstallVisible,
            isUpdateBannerVisible,
          });
          assert.match(cls, /^bottom-\[calc\(\d+(\.\d+)?rem\+env\(safe-area-inset-bottom\)\)\]$/);
        }
      }
    }
  }
});

test('isValidRepeatRange detects inverted ayah ranges cleanly', () => {
  assert.equal(isValidRepeatRange(1, 5), true);
  assert.equal(isValidRepeatRange(5, 5), true);
  assert.equal(isValidRepeatRange(8, 3), false);
});

test('computeFollowAyahTopOffset places ayah start near upper screen and clears fixed header', () => {
  assert.equal(computeFollowAyahTopOffset({ viewportHeight: 844, headerBottom: 92 }), 135);
  assert.equal(computeFollowAyahTopOffset({ viewportHeight: 844, headerBottom: 128 }), 148);
  assert.equal(computeFollowAyahTopOffset({ viewportHeight: 640, headerBottom: 92 }), 112);
  assert.equal(computeFollowAyahTopOffset({ viewportHeight: 1200, headerBottom: null }), 180);
});

test('computeFollowAyahScrollY scrolls ayah start to upper zone and clamps to document bounds', () => {
  // Ayah is low on screen (y=520) -> scroll down so its start sits at 135px
  assert.equal(
    computeFollowAyahScrollY({
      currentScrollY: 100,
      elementTop: 520,
      viewportHeight: 844,
      scrollHeight: 3000,
      headerBottom: 92,
    }),
    485
  );

  // Ayah already sits near targetTop (within tolerance) -> no scroll
  assert.equal(
    computeFollowAyahScrollY({
      currentScrollY: 485,
      elementTop: 145,
      viewportHeight: 844,
      scrollHeight: 3000,
      headerBottom: 92,
    }),
    null
  );

  // Clamp near top (never negative) and bottom (never past maxScrollY)
  assert.equal(
    computeFollowAyahScrollY({
      currentScrollY: 20,
      elementTop: 50,
      viewportHeight: 844,
      scrollHeight: 3000,
      headerBottom: 92,
    }),
    0
  );
  assert.equal(
    computeFollowAyahScrollY({
      currentScrollY: 900,
      elementTop: 700,
      viewportHeight: 844,
      scrollHeight: 2000,
      headerBottom: 92,
    }),
    1156
  );
});

