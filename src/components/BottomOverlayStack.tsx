import React from 'react';
import { useAudioStore } from '../store/useAudioStore';
import { useReadingDockStore } from '../store/useReadingDockStore';
import {
  getBottomOverlayStackClass,
  resolveBottomDockMode,
} from '../utils/floatingLayoutUtils';

interface BottomOverlayStackProps {
  children: React.ReactNode;
}

/**
 * Single responsive vertical stack for transient bottom banners/toasts so
 * offline alerts, update prompts, install banner, and exit toast can never
 * collide with each other or with the bottom reading/audio dock.
 */
export const BottomOverlayStack: React.FC<BottomOverlayStackProps> = ({ children }) => {
  const hasControls = useReadingDockStore((state) => state.controls !== null);
  const isAudioOpen = useAudioStore((state) => state.isOpen);
  const isAudioCollapsed = useAudioStore((state) => state.isPlayerCollapsed);

  const dockMode = resolveBottomDockMode({
    hasControls,
    isAudioOpen,
    isAudioCollapsed,
  });

  const offsetClass = getBottomOverlayStackClass(dockMode);

  return (
    <div
      data-testid="bottom-overlay-stack"
      data-dock-mode={dockMode}
      className={`fixed left-0 right-0 ${offsetClass} z-[56] px-3 flex flex-col-reverse items-center gap-2 pointer-events-none transition-[bottom] duration-200`}
    >
      {children}
    </div>
  );
};
