export type ProgressEvent =
  | { type: 'repetition' }
  | { type: 'repetition_undo' }
  | { type: 'set_complete' }
  | { type: 'set_done'; counted: boolean }
  | { type: 'set_retry' };

export interface ExerciseProgress {
  prescribedSets: number;
  prescribedRepetitions: number;
  currentSet: number;
  repetitionsInSet: number;
  setsCompleted: number;
  totalRepetitions: number;
}

export function initialProgress(prescribedSets: number, prescribedRepetitions: number): ExerciseProgress {
  return { prescribedSets, prescribedRepetitions, currentSet: 1, repetitionsInSet: 0, setsCompleted: 0, totalRepetitions: 0 };
}

export function allSetsDone(progress: ExerciseProgress): boolean {
  return progress.setsCompleted >= progress.prescribedSets;
}

export function setTargetReached(progress: ExerciseProgress): boolean {
  return progress.repetitionsInSet >= progress.prescribedRepetitions;
}

export function progressReducer(state: ExerciseProgress, event: ProgressEvent): ExerciseProgress {
  if (allSetsDone(state)) return state;
  switch (event.type) {
    case 'repetition':
      if (setTargetReached(state)) return state;
      return { ...state, repetitionsInSet: state.repetitionsInSet + 1, totalRepetitions: state.totalRepetitions + 1 };
    case 'repetition_undo':
      if (state.repetitionsInSet === 0) return state;
      return { ...state, repetitionsInSet: state.repetitionsInSet - 1, totalRepetitions: state.totalRepetitions - 1 };
    case 'set_retry':
      if (state.repetitionsInSet === 0) return state;
      return { ...state, repetitionsInSet: 0, totalRepetitions: state.totalRepetitions - state.repetitionsInSet };
    case 'set_done': {
      const missing = event.counted ? 0 : Math.max(0, state.prescribedRepetitions - state.repetitionsInSet);
      return {
        ...state,
        setsCompleted: state.setsCompleted + 1,
        currentSet: state.currentSet + 1,
        repetitionsInSet: 0,
        totalRepetitions: state.totalRepetitions + missing,
      };
    }
    case 'set_complete':
      if (!setTargetReached(state)) return state;
      return { ...state, setsCompleted: state.setsCompleted + 1, currentSet: state.currentSet + 1, repetitionsInSet: 0 };
  }
}

export type ProgressSource = 'manual-development' | 'camera' | 'camera-corrected';

export const CURRENT_PROGRESS_SOURCE: ProgressSource = 'manual-development';

export const PROGRESS_SOURCE_LABELS: Record<ProgressSource, string> = {
  'manual-development': 'Counted by voice or touch',
  camera: 'Counted by camera',
  'camera-corrected': 'Counted by camera, corrected by hand',
};
