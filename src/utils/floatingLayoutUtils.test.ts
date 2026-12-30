import test from 'node:test';
import assert from 'node:assert/strict';
import {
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
