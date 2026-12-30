import { create } from 'zustand';

export type ScrollSpeed = 5 | 10 | 15 | 20;

export interface ReadingDockControls {
  isAutoScrolling: boolean;
  scrollSpeed: ScrollSpeed;
  speedLabel: string;
  onToggleAutoScroll: () => void;
  onCycleSpeed: () => void;
  onToggleAudio: () => void;
}

interface ReadingDockStore {
  controls: ReadingDockControls | null;
  setControls: (controls: ReadingDockControls | null) => void;
  clearControls: () => void;
}

export const useReadingDockStore = create<ReadingDockStore>((set) => ({
  controls: null,
  setControls: (controls) => set({ controls }),
  clearControls: () => set({ controls: null }),
}));
