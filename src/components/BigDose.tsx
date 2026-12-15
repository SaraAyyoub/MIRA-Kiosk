import type { KioskSessionExercise } from '../types';

export function BigDose({ exercise }: { exercise: KioskSessionExercise }) {
  return (
    <p className="big-dose">
      <span>
        <strong>{exercise.prescribedSets}</strong> {exercise.prescribedSets === 1 ? 'set' : 'sets'}
      </span>
      <span>
        <strong>{exercise.prescribedRepetitions}</strong> reps
      </span>
    </p>
  );
}
