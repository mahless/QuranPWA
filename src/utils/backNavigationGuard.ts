import { NavigateFunction } from 'react-router-dom';

export type GuardRole = 'exit_base' | 'home_guard';

export interface HistoryGuardState {
  usr?: Record<string, unknown> | null;
  key?: string;
  idx?: number;
  __appGuardRole?: GuardRole;
  modalOpen?: boolean;
  modalId?: string;
  modalToken?: string;
  modalStack?: string[];
  [key: string]: unknown;
}

export type BootstrapPlan =
  | { action: 'noop'; exitBaseIdx: number; homeGuardIdx: number }
  | { action: 'push_home_guard'; exitBaseIdx: number; homeGuardIdx: number }
  | { action: 'init_home_pair'; exitBaseIdx: number; homeGuardIdx: number }
  | {
      action: 'init_deep_link';
      exitBaseIdx: number;
      homeGuardIdx: number;
      originalUrl: string;
      originalKey: string;
      originalUsr: Record<string, unknown> | null;
    };

export type RouteSyncPlan =
  | { action: 'none' }
  | { action: 'insert_home_guard_before_route'; guardIdx: number; routeIdx: number }
  | { action: 'ensure_home_guard'; exitBaseIdx: number; homeGuardIdx: number };

export type GoHomePlan =
  | { action: 'scroll_top' }
  | { action: 'history_go'; delta: number }
  | { action: 'navigate_replace' };

const EXIT_BASE_IDX_KEY = '__app_exit_base_idx';
const HOME_GUARD_IDX_KEY = '__app_home_guard_idx';

let exitBaseIdxMemory: number | null = null;
let homeGuardIdxMemory: number | null = null;
let modalSeq = 0;

function readSessionNumber(key: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(key);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

function writeSessionNumber(key: string, value: number) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(key, String(value));
  } catch {
    // Ignore restricted sessionStorage
  }
}

export function setGuardIndices(exitBaseIdx: number, homeGuardIdx: number) {
  exitBaseIdxMemory = exitBaseIdx;
  homeGuardIdxMemory = homeGuardIdx;
  writeSessionNumber(EXIT_BASE_IDX_KEY, exitBaseIdx);
  writeSessionNumber(HOME_GUARD_IDX_KEY, homeGuardIdx);
}

export function getExitBaseIdx(): number {
  if (exitBaseIdxMemory !== null) return exitBaseIdxMemory;
  const stored = readSessionNumber(EXIT_BASE_IDX_KEY);
  if (stored !== null) {
    exitBaseIdxMemory = stored;
    return stored;
  }
  return 0;
}

export function getHomeGuardIdx(): number {
  if (homeGuardIdxMemory !== null) return homeGuardIdxMemory;
  const stored = readSessionNumber(HOME_GUARD_IDX_KEY);
  if (stored !== null) {
    homeGuardIdxMemory = stored;
    return stored;
  }
  return 1;
}

export function getGuardRole(state: unknown): GuardRole | null {
  if (!state || typeof state !== 'object') return null;
  const record = state as HistoryGuardState;
  const topRole = record.__appGuardRole;
  if (topRole === 'exit_base' || topRole === 'home_guard') return topRole;
  const usr = record.usr;
  if (usr && typeof usr === 'object') {
    const usrRole = (usr as Record<string, unknown>).__appGuardRole;
    if (usrRole === 'exit_base' || usrRole === 'home_guard') return usrRole;
  }
  return null;
}

export function getHistoryIndex(state: unknown, fallback = 0): number {
  if (!state || typeof state !== 'object') return fallback;
  const idx = (state as HistoryGuardState).idx;
  return typeof idx === 'number' && Number.isFinite(idx) ? idx : fallback;
}

export function getModalStack(state: unknown): string[] {
  if (!state || typeof state !== 'object') return [];
  const stack = (state as HistoryGuardState).modalStack;
  return Array.isArray(stack) ? stack.filter((item): item is string => typeof item === 'string') : [];
}

export function makeGuardHistoryState(role: GuardRole, idx: number): HistoryGuardState {
  return {
    usr: { __appGuardRole: role },
    key: role === 'exit_base' ? 'app-exit-base' : 'app-home-guard',
    idx,
    __appGuardRole: role,
  };
}

export function computeBootstrapPlan(params: {
  pathname: string;
  search?: string;
  hash?: string;
  state: unknown;
  persistedExitBaseIdx: number | null;
  persistedHomeGuardIdx: number | null;
}): BootstrapPlan {
  const { pathname, search = '', hash = '', state, persistedExitBaseIdx, persistedHomeGuardIdx } = params;
  const role = getGuardRole(state);
  const currentIdx = getHistoryIndex(state, 0);

  if (role === 'home_guard') {
    const homeIdx = Math.max(1, currentIdx);
    return {
      action: 'noop',
      exitBaseIdx: homeIdx - 1,
      homeGuardIdx: homeIdx,
    };
  }

  if (role === 'exit_base') {
    const exitIdx = Math.max(0, currentIdx);
    return {
      action: 'push_home_guard',
      exitBaseIdx: exitIdx,
      homeGuardIdx: exitIdx + 1,
    };
  }

  if (pathname === '/') {
    const isModal = Boolean((state as HistoryGuardState | null)?.modalOpen);
    if (
      isModal &&
      persistedExitBaseIdx !== null &&
      persistedHomeGuardIdx !== null &&
      currentIdx > persistedHomeGuardIdx
    ) {
      return {
        action: 'noop',
        exitBaseIdx: persistedExitBaseIdx,
        homeGuardIdx: persistedHomeGuardIdx,
      };
    }

    const baseIdx = Math.max(0, currentIdx);
    return {
      action: 'init_home_pair',
      exitBaseIdx: baseIdx,
      homeGuardIdx: baseIdx + 1,
    };
  }

  if (
    persistedExitBaseIdx !== null &&
    persistedHomeGuardIdx !== null &&
    currentIdx > persistedHomeGuardIdx
  ) {
    return {
      action: 'noop',
      exitBaseIdx: persistedExitBaseIdx,
      homeGuardIdx: persistedHomeGuardIdx,
    };
  }

  const record = (state && typeof state === 'object' ? state : {}) as HistoryGuardState;
  return {
    action: 'init_deep_link',
    exitBaseIdx: 0,
    homeGuardIdx: 1,
    originalUrl: `${pathname}${search}${hash}`,
    originalKey: typeof record.key === 'string' && record.key ? record.key : 'initial-route',
    originalUsr: record.usr && typeof record.usr === 'object' ? record.usr : null,
  };
}

export function computeRouteSyncPlan(params: {
  pathname: string;
  state: unknown;
  exitBaseIdx: number;
  homeGuardIdx: number;
}): RouteSyncPlan {
  const { pathname, state, exitBaseIdx, homeGuardIdx } = params;
  const role = getGuardRole(state);
  const currentIdx = getHistoryIndex(state, 0);
  const isModal = Boolean((state as HistoryGuardState | null)?.modalOpen);

  if (pathname === '/') {
    if (role === 'home_guard') {
      return { action: 'none' };
    }
    if (role === 'exit_base') {
      return { action: 'none' };
    }
    if (!isModal && currentIdx <= exitBaseIdx) {
      return {
        action: 'ensure_home_guard',
        exitBaseIdx,
        homeGuardIdx: exitBaseIdx + 1,
      };
    }
    return { action: 'none' };
  }

  if (!isModal && currentIdx <= exitBaseIdx + 1 && homeGuardIdx === exitBaseIdx + 1) {
    return {
      action: 'insert_home_guard_before_route',
      guardIdx: exitBaseIdx + 1,
      routeIdx: exitBaseIdx + 2,
    };
  }

  return { action: 'none' };
}

export function computeModalPushPlan(params: {
  currentState: unknown;
  modalId: string;
  token: string;
  exitBaseIdx: number;
}): {
  needsHomeGuardPush: boolean;
  homeGuardState?: HistoryGuardState;
  modalState: HistoryGuardState;
} {
  const { currentState, modalId, token, exitBaseIdx } = params;
  const role = getGuardRole(currentState);
  const needsHomeGuardPush = role === 'exit_base';

  const baseIdx = needsHomeGuardPush ? exitBaseIdx + 1 : getHistoryIndex(currentState, 0);
  const homeGuardState = needsHomeGuardPush
    ? makeGuardHistoryState('home_guard', baseIdx)
    : undefined;

  const existingRecord =
    !needsHomeGuardPush && currentState && typeof currentState === 'object'
      ? (currentState as HistoryGuardState)
      : {};

  const existingStack = needsHomeGuardPush ? [] : getModalStack(currentState);
  const nextStack = existingStack.includes(token) ? existingStack : [...existingStack, token];

  const modalState: HistoryGuardState = {
    usr: existingRecord.usr ?? (needsHomeGuardPush ? { __appGuardRole: 'home_guard' } : null),
    key: typeof existingRecord.key === 'string' ? existingRecord.key : undefined,
    idx: baseIdx + 1,
    modalOpen: true,
    modalId,
    modalToken: token,
    modalStack: nextStack,
  };

  return {
    needsHomeGuardPush,
    homeGuardState,
    modalState,
  };
}

export function shouldCloseModalOnPopState(eventState: unknown, modalToken: string): boolean {
  const stack = getModalStack(eventState);
  return !stack.includes(modalToken);
}

export function shouldShowExitPromptOnPopState(params: {
  pathname: string;
  state: unknown;
  hasOpenModal?: boolean;
}): boolean {
  const { pathname, state, hasOpenModal = false } = params;
  if (hasOpenModal) return false;
  if (pathname !== '/') return false;
  return getGuardRole(state) === 'exit_base';
}

export function getExitToastBottomClass(options: {
  isOfflineBannerVisible: boolean;
  isFloatingInstallVisible: boolean;
}): string {
  if (options.isOfflineBannerVisible && options.isFloatingInstallVisible) {
    return 'bottom-[calc(14rem+env(safe-area-inset-bottom))]';
  }
  if (options.isFloatingInstallVisible) {
    return 'bottom-[calc(10.5rem+env(safe-area-inset-bottom))]';
  }
  if (options.isOfflineBannerVisible) {
    return 'bottom-[calc(9.25rem+env(safe-area-inset-bottom))]';
  }
  return 'bottom-[calc(6.25rem+env(safe-area-inset-bottom))]';
}

export function computeGoHomePlan(params: {
  pathname: string;
  currentIdx: number;
  homeGuardIdx: number;
  historyLength?: number;
}): GoHomePlan {
  const { pathname, currentIdx, homeGuardIdx, historyLength } = params;
  if (pathname === '/') {
    return { action: 'scroll_top' };
  }
  if (homeGuardIdx >= 0 && currentIdx > homeGuardIdx) {
    const delta = homeGuardIdx - currentIdx;
    if (typeof historyLength === 'number' && historyLength > 0 && Math.abs(delta) >= historyLength) {
      return { action: 'navigate_replace' };
    }
    return { action: 'history_go', delta };
  }
  return { action: 'navigate_replace' };
}

export function bootstrapHistoryGuard() {
  if (typeof window === 'undefined') return;

  const plan = computeBootstrapPlan({
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
    hash: window.location.hash || '',
    state: window.history.state,
    persistedExitBaseIdx: readSessionNumber(EXIT_BASE_IDX_KEY),
    persistedHomeGuardIdx: readSessionNumber(HOME_GUARD_IDX_KEY),
  });

  const currentUrl = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;

  if (plan.action === 'noop') {
    setGuardIndices(plan.exitBaseIdx, plan.homeGuardIdx);
    return;
  }

  if (plan.action === 'push_home_guard') {
    window.history.pushState(
      makeGuardHistoryState('home_guard', plan.homeGuardIdx),
      '',
      currentUrl
    );
    setGuardIndices(plan.exitBaseIdx, plan.homeGuardIdx);
    return;
  }

  if (plan.action === 'init_home_pair') {
    window.history.replaceState(
      makeGuardHistoryState('exit_base', plan.exitBaseIdx),
      '',
      currentUrl
    );
    window.history.pushState(
      makeGuardHistoryState('home_guard', plan.homeGuardIdx),
      '',
      currentUrl
    );
    setGuardIndices(plan.exitBaseIdx, plan.homeGuardIdx);
    return;
  }

  if (plan.action === 'init_deep_link') {
    window.history.replaceState(makeGuardHistoryState('exit_base', plan.exitBaseIdx), '', '/');
    window.history.pushState(makeGuardHistoryState('home_guard', plan.homeGuardIdx), '', '/');
    window.history.pushState(
      {
        usr: plan.originalUsr,
        key: plan.originalKey,
        idx: plan.homeGuardIdx + 1,
      },
      '',
      plan.originalUrl
    );
    setGuardIndices(plan.exitBaseIdx, plan.homeGuardIdx);
  }
}

export function syncHistoryGuardOnLocationChange(pathname: string) {
  if (typeof window === 'undefined') return;
  const state = window.history.state;
  const role = getGuardRole(state);

  if (pathname === '/' && role === 'home_guard') {
    const idx = getHistoryIndex(state, 1);
    setGuardIndices(Math.max(0, idx - 1), idx);
    return;
  }

  const exitBaseIdx = getExitBaseIdx();
  const homeGuardIdx = getHomeGuardIdx();
  const plan = computeRouteSyncPlan({
    pathname,
    state,
    exitBaseIdx,
    homeGuardIdx,
  });

  if (plan.action === 'insert_home_guard_before_route') {
    const currentState = (window.history.state || {}) as HistoryGuardState;
    const currentUrl = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;
    window.history.replaceState(makeGuardHistoryState('home_guard', plan.guardIdx), '', '/');
    window.history.pushState(
      {
        ...currentState,
        idx: plan.routeIdx,
      },
      '',
      currentUrl
    );
    setGuardIndices(exitBaseIdx, plan.guardIdx);
    return;
  }

  if (plan.action === 'ensure_home_guard') {
    const currentUrl = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;
    window.history.replaceState(makeGuardHistoryState('exit_base', plan.exitBaseIdx), '', currentUrl);
    window.history.pushState(makeGuardHistoryState('home_guard', plan.homeGuardIdx), '', currentUrl);
    setGuardIndices(plan.exitBaseIdx, plan.homeGuardIdx);
  }
}

export function nextModalToken(modalId: string): string {
  modalSeq += 1;
  return `${modalId}_${modalSeq}`;
}

export function pushModalHistoryState(modalId: string, token: string) {
  if (typeof window === 'undefined') return;
  const currentState = window.history.state;
  const exitBaseIdx = getExitBaseIdx();
  const plan = computeModalPushPlan({
    currentState,
    modalId,
    token,
    exitBaseIdx,
  });

  if (plan.needsHomeGuardPush && plan.homeGuardState) {
    const homeIdx = plan.homeGuardState.idx ?? exitBaseIdx + 1;
    window.history.pushState(plan.homeGuardState, '', '/');
    setGuardIndices(exitBaseIdx, homeIdx);
  }

  const currentUrl = `${window.location.pathname || '/'}${window.location.search || ''}${window.location.hash || ''}`;
  window.history.pushState(plan.modalState, '', currentUrl);
}

export function goToHomeRoot(navigate: NavigateFunction, currentPathname: string) {
  if (typeof window === 'undefined') {
    navigate('/', { replace: true });
    return;
  }

  const livePathname = window.location.pathname || currentPathname;
  const currentIdx = getHistoryIndex(window.history.state, -1);
  const homeGuardIdx = getHomeGuardIdx();
  const plan = computeGoHomePlan({
    pathname: livePathname,
    currentIdx,
    homeGuardIdx,
    historyLength: window.history.length,
  });

  if (plan.action === 'scroll_top') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  if (plan.action === 'history_go') {
    let settled = false;
    const finishFallback = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('popstate', onPop);
      if ((window.location.pathname || '/') !== '/') {
        navigate('/', { replace: true });
      }
    };
    const onPop = () => {
      window.setTimeout(finishFallback, 20);
    };
    window.addEventListener('popstate', onPop, { once: true });
    window.setTimeout(finishFallback, 120);
    window.history.go(plan.delta);
    return;
  }

  navigate('/', { replace: true });
}
