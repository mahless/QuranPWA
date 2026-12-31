import { create } from 'zustand';

export type UpdateStatus = 'idle' | 'downloading' | 'available' | 'updating';

interface UpdateState {
  status: UpdateStatus;
  availableVersion: string | null;
  dismissed: boolean;
  applyUpdateFn: (() => void) | null;
  setDownloading: (version?: string | null) => void;
  setUpdateAvailable: (options: {
    version?: string | null;
    applyUpdate: () => void;
    forceShow?: boolean;
  }) => void;
  setUpdating: () => void;
  dismissUpdate: () => void;
  showUpdateBanner: () => void;
  resetUpdateState: () => void;
  triggerApplyUpdate: () => void;
}

export const useUpdateStore = create<UpdateState>((set, get) => ({
  status: 'idle',
  availableVersion: null,
  dismissed: false,
  applyUpdateFn: null,
  setDownloading: (version = null) =>
    set((state) => {
      if (state.status === 'updating') return state;
      return {
        status: 'downloading',
        availableVersion: version ?? state.availableVersion,
        dismissed: false,
      };
    }),
  setUpdateAvailable: ({ version = null, applyUpdate, forceShow = false }) =>
    set((state) => {
      if (state.status === 'updating') {
        return { applyUpdateFn: applyUpdate };
      }
      return {
        status: 'available',
        availableVersion: version ?? state.availableVersion,
        applyUpdateFn: applyUpdate,
        dismissed: forceShow ? false : state.dismissed,
      };
    }),
  setUpdating: () => set({ status: 'updating', dismissed: false }),
  dismissUpdate: () => set({ dismissed: true }),
  showUpdateBanner: () => set({ dismissed: false }),
  resetUpdateState: () =>
    set({ status: 'idle', availableVersion: null, dismissed: false, applyUpdateFn: null }),
  triggerApplyUpdate: () => {
    const { status, applyUpdateFn } = get();
    if (status === 'updating' || !applyUpdateFn) return;
    set({ status: 'updating', dismissed: false });
    applyUpdateFn();
  },
}));
