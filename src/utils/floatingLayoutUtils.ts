export type BottomDockMode = 'none' | 'controls-only' | 'side-by-side' | 'stacked';

export function resolveBottomDockMode(params: {
  hasControls: boolean;
  isAudioOpen: boolean;
  isAudioCollapsed: boolean;
}): BottomDockMode {
  const { hasControls, isAudioOpen, isAudioCollapsed } = params;
  if (!hasControls && !isAudioOpen) return 'none';
  if (!isAudioOpen) return 'controls-only';
  return isAudioCollapsed ? 'side-by-side' : 'stacked';
}

export function getBottomOverlayStackClass(dockMode: BottomDockMode): string {
  switch (dockMode) {
    case 'stacked':
      return 'bottom-[calc(15.25rem+env(safe-area-inset-bottom))]';
    case 'controls-only':
    case 'side-by-side':
      return 'bottom-[calc(9.55rem+env(safe-area-inset-bottom))]';
    case 'none':
    default:
      return 'bottom-[calc(5.75rem+env(safe-area-inset-bottom))]';
  }
}

export function shouldTriggerReconnectToast(params: {
  wasOnline: boolean;
  isOnline: boolean;
}): boolean {
  return !params.wasOnline && params.isOnline;
}

const EXIT_TOAST_OFFSET_CLASSES: Record<string, string> = {
  '6.25': 'bottom-[calc(6.25rem+env(safe-area-inset-bottom))]',
  '9.25': 'bottom-[calc(9.25rem+env(safe-area-inset-bottom))]',
  '9.75': 'bottom-[calc(9.75rem+env(safe-area-inset-bottom))]',
  '10.05': 'bottom-[calc(10.05rem+env(safe-area-inset-bottom))]',
  '10.5': 'bottom-[calc(10.5rem+env(safe-area-inset-bottom))]',
  '12.75': 'bottom-[calc(12.75rem+env(safe-area-inset-bottom))]',
  '13.05': 'bottom-[calc(13.05rem+env(safe-area-inset-bottom))]',
  '13.5': 'bottom-[calc(13.5rem+env(safe-area-inset-bottom))]',
  '13.55': 'bottom-[calc(13.55rem+env(safe-area-inset-bottom))]',
  '14': 'bottom-[calc(14rem+env(safe-area-inset-bottom))]',
  '14.3': 'bottom-[calc(14.3rem+env(safe-area-inset-bottom))]',
  '15.75': 'bottom-[calc(15.75rem+env(safe-area-inset-bottom))]',
  '16.55': 'bottom-[calc(16.55rem+env(safe-area-inset-bottom))]',
  '17.5': 'bottom-[calc(17.5rem+env(safe-area-inset-bottom))]',
  '17.8': 'bottom-[calc(17.8rem+env(safe-area-inset-bottom))]',
  '18.75': 'bottom-[calc(18.75rem+env(safe-area-inset-bottom))]',
  '19.25': 'bottom-[calc(19.25rem+env(safe-area-inset-bottom))]',
  '20': 'bottom-[calc(20rem+env(safe-area-inset-bottom))]',
  '20.8': 'bottom-[calc(20.8rem+env(safe-area-inset-bottom))]',
  '21.3': 'bottom-[calc(21.3rem+env(safe-area-inset-bottom))]',
  '22.25': 'bottom-[calc(22.25rem+env(safe-area-inset-bottom))]',
  '23': 'bottom-[calc(23rem+env(safe-area-inset-bottom))]',
  '23.5': 'bottom-[calc(23.5rem+env(safe-area-inset-bottom))]',
  '26.5': 'bottom-[calc(26.5rem+env(safe-area-inset-bottom))]',
};

export function getExitToastBottomClassForDock(options: {
  dockMode?: BottomDockMode;
  isOfflineBannerVisible: boolean;
  isFloatingInstallVisible: boolean;
  isUpdateBannerVisible?: boolean;
}): string {
  const dockOffsetRem =
    options.dockMode === 'stacked'
      ? 9.5
      : options.dockMode === 'controls-only' || options.dockMode === 'side-by-side'
        ? 3.8
        : 0;

  let rem = 6.25 + dockOffsetRem;
  if (options.isOfflineBannerVisible) rem += 3;
  if (options.isFloatingInstallVisible) rem += 4.25;
  if (options.isUpdateBannerVisible) rem += 3.5;

  const key = String(Math.round(rem * 100) / 100);
  return EXIT_TOAST_OFFSET_CLASSES[key] ?? 'bottom-[calc(19.25rem+env(safe-area-inset-bottom))]';
}

export function isValidRepeatRange(fromAyah: number, toAyah: number): boolean {
  return Number.isFinite(fromAyah) && Number.isFinite(toAyah) && fromAyah <= toAyah;
}
