export type RunnerPhaseKind = 'overview' | 'prepare' | 'countdown' | 'exercise' | 'result' | 'complete';

const HIDDEN: ReadonlySet<RunnerPhaseKind> = new Set(['countdown', 'exercise']);

export function adminAllowedDuring(phase: RunnerPhaseKind): boolean {
  return !HIDDEN.has(phase);
}

export type AdminItem = 'wifi' | 'unlink' | 'signout';
export type KioskViewKind = 'loading' | 'config-error' | 'signed-out' | 'not-kiosk' | 'ready' | 'connected' | 'error';

const WIFI_ONLY: readonly AdminItem[] = ['wifi'];
const ALL_ITEMS: readonly AdminItem[] = ['wifi', 'signout'];
const LINKED_IDLE_ITEMS: readonly AdminItem[] = ['wifi', 'unlink', 'signout'];
const NONE: readonly AdminItem[] = [];

export function adminItems(
  view: KioskViewKind,
  signedIn: boolean,
  runnerAllowsAdmin: boolean,
  robotLinked = false,
): readonly AdminItem[] {
  if (view === 'signed-out' || view === 'config-error') return WIFI_ONLY;
  if (!signedIn) return NONE;
  if (view === 'connected' && !runnerAllowsAdmin) return NONE;
  if (view === 'ready' && robotLinked) return LINKED_IDLE_ITEMS;
  return ALL_ITEMS;
}
