import { allSetsDone, type ExerciseProgress } from './exerciseProgress.ts';

export const MAX_REST_SECONDS = 180;

export const NEXT_SET_CUE = 'Next set.';

export function normalizeRestSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) return 0;
  return Math.min(value, MAX_REST_SECONDS);
}

export type AfterSet =
  | { kind: 'rest'; seconds: number }
  | { kind: 'next-set' }
  | { kind: 'exercise-done' };

export function afterSetComplete(progress: ExerciseProgress, restSeconds: number): AfterSet {
  if (allSetsDone(progress)) return { kind: 'exercise-done' };
  const seconds = normalizeRestSeconds(restSeconds);
  return seconds > 0 ? { kind: 'rest', seconds } : { kind: 'next-set' };
}

export function restCue(seconds: number): string {
  return `Rest for ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
}

export function secondsLeft(endsAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
}

export function formatRest(seconds: number): string {
  if (seconds < 60) return String(seconds);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
