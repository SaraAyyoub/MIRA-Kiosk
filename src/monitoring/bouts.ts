export const BOUT_REPETITIONS = 5;
export const WARNING_GAP_MS = 20_000;
export const WARNING_HOLD_MS = 8_000;
export const STALL_MS = 12_000;

export interface Bout {
  setNumber: number;
  boutNumber: number;
  startMs: number;
  endMs: number;
}

export interface BoutTracker {
  setNumber: number;
  startMs: number;
  sent: number;
  repetitions: number;
  lastProgressMs: number;
}

export function startBouts(setNumber: number, nowMs: number): BoutTracker {
  return { setNumber, startMs: nowMs, sent: 0, repetitions: 0, lastProgressMs: nowMs };
}

export function observeRepetitions(
  tracker: BoutTracker,
  repetitionsInSet: number,
  nowMs: number,
): { tracker: BoutTracker; bouts: Bout[] } {
  let t: BoutTracker = {
    ...tracker,
    repetitions: repetitionsInSet,
    lastProgressMs: repetitionsInSet > tracker.repetitions ? nowMs : tracker.lastProgressMs,
  };
  const bouts: Bout[] = [];
  while (repetitionsInSet >= BOUT_REPETITIONS * (t.sent + 1)) {
    bouts.push({ setNumber: t.setNumber, boutNumber: t.sent + 1, startMs: t.startMs, endMs: nowMs });
    t = { ...t, sent: t.sent + 1, startMs: nowMs };
  }
  return { tracker: t, bouts };
}

export const MIN_LAST_BOUT_MS = 3_000;

export function finishBouts(
  tracker: BoutTracker,
  prescribedRepetitions: number,
  counted: boolean,
  nowMs: number,
): { tracker: BoutTracker; bouts: Bout[] } {
  const open = tracker.sent < boutsPerSet(prescribedRepetitions);
  const moved = !counted || tracker.repetitions > tracker.sent * BOUT_REPETITIONS;
  if (!open || !moved || nowMs - tracker.startMs < MIN_LAST_BOUT_MS) return { tracker, bouts: [] };
  const bout: Bout = { setNumber: tracker.setNumber, boutNumber: tracker.sent + 1, startMs: tracker.startMs, endMs: nowMs };
  return { tracker: { ...tracker, sent: tracker.sent + 1, startMs: nowMs }, bouts: [bout] };
}

export const DONE_GUARD_MS = 3_000;

export function doneAllowed(tracker: BoutTracker, repetitionsInSet: number, nowMs: number): boolean {
  return repetitionsInSet > 0 || nowMs - tracker.startMs >= DONE_GUARD_MS;
}

export const boutsPerSet = (repetitions: number) => Math.floor(Math.max(0, repetitions) / BOUT_REPETITIONS);

export class WarningGate {
  last: number | null = null;

  allow(nowMs: number, spanStartMs: number): boolean {
    if (this.last !== null && (nowMs - this.last < WARNING_GAP_MS || this.last >= spanStartMs)) return false;
    this.last = nowMs;
    return true;
  }
}

export interface HeldWarning {
  text: string;
  sinceMs: number;
}

export const holdExpired = (held: HeldWarning | null, nowMs: number) =>
  held !== null && nowMs - held.sinceMs >= WARNING_HOLD_MS;

export function boutWarningText(exerciseName: string): string {
  const name = exerciseName.trim();
  return name
    ? `That didn't look like ${name}. Please follow the exercise on the screen.`
    : "That didn't look like the exercise. Please follow the exercise on the screen.";
}

export function stallCheckDue(input: {
  nowMs: number;
  lastProgressMs: number;
  lastCheckMs: number | null;
  counting: boolean;
  cameraCounting: boolean;
  motion: number | null;
  minMotion: number;
  inFlight: boolean;
}): boolean {
  const { nowMs, lastProgressMs, lastCheckMs, counting, cameraCounting, motion, minMotion, inFlight } = input;
  if (!counting || !cameraCounting || inFlight || motion === null || motion < minMotion) return false;
  return nowMs - Math.max(lastProgressMs, lastCheckMs ?? -Infinity) >= STALL_MS;
}
