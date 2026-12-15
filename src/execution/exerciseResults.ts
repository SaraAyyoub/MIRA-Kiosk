import type { KioskSessionExercise, SessionUpdateResult } from '../types';
import type { ExerciseProgress, ProgressSource } from './exerciseProgress.ts';

export interface RecordedResult {
  sequenceNumber: number;
  setsCompleted: number;
  repetitionsCompleted: number;
  prescribedSets: number;
  prescribedRepetitions: number;
  source: ProgressSource;
}

export type SummaryRow =
  | { kind: 'completed'; exercise: KioskSessionExercise; result: RecordedResult }
  | { kind: 'completed-unavailable'; exercise: KioskSessionExercise }
  | { kind: 'skipped'; exercise: KioskSessionExercise }
  | { kind: 'not-finished'; exercise: KioskSessionExercise };

export const MOVEMENT_QUALITY = {
  available: false,
  label: 'Not available',
  explanation: 'Automatic movement assessment is not connected. No score has been generated.',
} as const;

export function prescribedTotalRepetitions(prescribedSets: number, prescribedRepetitions: number): number {
  return prescribedSets * prescribedRepetitions;
}

export function confirmedResult(
  exercise: KioskSessionExercise,
  sent: { setsCompleted: number; repetitionsCompleted: number },
  response: SessionUpdateResult,
  source: ProgressSource,
): RecordedResult | null {
  if (response.already || response.status !== 'completed') return null;
  return {
    sequenceNumber: exercise.sequenceNumber,
    setsCompleted: sent.setsCompleted,
    repetitionsCompleted: sent.repetitionsCompleted,
    prescribedSets: exercise.prescribedSets,
    prescribedRepetitions: exercise.prescribedRepetitions,
    source,
  };
}

export function completionValues(progress: ExerciseProgress): { setsCompleted: number; repetitionsCompleted: number } {
  return { setsCompleted: progress.setsCompleted, repetitionsCompleted: progress.totalRepetitions };
}

export function buildSessionSummary(
  exercises: KioskSessionExercise[],
  results: Readonly<Record<number, RecordedResult>>,
): SummaryRow[] {
  return exercises.map((exercise) => {
    if (exercise.status === 'skipped') return { kind: 'skipped', exercise };
    if (exercise.status !== 'completed') return { kind: 'not-finished', exercise };
    const result = results[exercise.sequenceNumber];
    return result ? { kind: 'completed', exercise, result } : { kind: 'completed-unavailable', exercise };
  });
}
