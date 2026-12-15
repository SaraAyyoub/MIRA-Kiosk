import type { ExerciseCode, RepPhase, RepsSnapshot } from './types.ts';

export const STALE_MS = 3000;
export const NOT_VISIBLE_MS = 5000;

export type CountSource = 'camera' | 'manual';

export interface CameraRepsState {
  epoch: string | null;
  lastCount: number | null;
  setStartCount: number | null;
  lastFreshMs: number | null;
  lastVisibleMs: number | null;
  phase: RepPhase | null;
}

export const INITIAL_CAMERA_STATE: CameraRepsState = {
  epoch: null,
  lastCount: null,
  setStartCount: null,
  lastFreshMs: null,
  lastVisibleMs: null,
  phase: null,
};

export function sourceAt(state: CameraRepsState, nowMs: number): CountSource {
  const fresh = state.lastFreshMs !== null && nowMs - state.lastFreshMs <= STALE_MS;
  const visible = state.lastVisibleMs !== null && nowMs - state.lastVisibleMs <= NOT_VISIBLE_MS;
  return fresh && visible ? 'camera' : 'manual';
}

export function rebaseline(state: CameraRepsState): CameraRepsState {
  return { ...state, lastCount: null, setStartCount: null };
}

export function observeReps(
  state: CameraRepsState,
  reps: RepsSnapshot | null,
  code: ExerciseCode,
  nowMs: number,
): { state: CameraRepsState; newReps: number } {
  if (!reps) return { state, newReps: 0 };
  const wasCamera = sourceAt(state, nowMs) === 'camera';
  const count = reps.counts[code];
  const phase = reps.phases[code];
  const visible = phase !== 'gap';
  let next: CameraRepsState = {
    ...state,
    phase,
    lastFreshMs: nowMs,
    lastVisibleMs: visible ? nowMs : state.lastVisibleMs,
  };
  if (state.epoch !== reps.epoch || state.lastCount === null || count < state.lastCount) {
    next = { ...next, epoch: reps.epoch, lastCount: count, setStartCount: count };
    return { state: next, newReps: 0 };
  }
  const delta = count - state.lastCount;
  next = { ...next, lastCount: count };
  return { state: next, newReps: wasCamera && visible ? delta : 0 };
}

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty',
  'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven',
  'twenty-eight', 'twenty-nine', 'thirty',
];

export function spokenNumber(n: number): string {
  return NUMBER_WORDS[n] ?? String(n);
}

export const SET_COMPLETE_TEXT = 'I counted all your repetitions. Great work!';
export const SAY_DONE_TEXT = 'Say “done” when you finish the set';
