import { SET_COMPLETE_TEXT, spokenNumber } from '../monitoring/cameraReps.ts';
import { allSetsDone, setTargetReached, type ExerciseProgress } from './exerciseProgress.ts';
import { NEXT_SET_CUE, restCue, type AfterSet } from './restBetweenSets.ts';

export function repetitionCues(next: ExerciseProgress, spokenCount: boolean): { cues: string[]; prompted: boolean } {
  const cues = spokenCount ? [spokenNumber(next.repetitionsInSet)] : [];
  const prompted = setTargetReached(next) && !allSetsDone(next);
  if (prompted) cues.push(SET_COMPLETE_TEXT);
  return { cues, prompted };
}

export function setCompleteCues(after: AfterSet): string[] {
  if (after.kind === 'rest') return [restCue(after.seconds)];
  if (after.kind === 'next-set') return [NEXT_SET_CUE];
  return [];
}

export const REST_END_CUES: readonly string[] = [NEXT_SET_CUE];
