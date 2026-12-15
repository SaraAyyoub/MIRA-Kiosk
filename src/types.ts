export interface PairSessionRequest {
  code: string;
}

export type PairSessionResponse = { ok: true } | { ok: false; message: string; code: string | null };

export interface KioskSessionExercise {
  sequenceNumber: number;
  code: string;
  name: string;
  description: string;
  instructions: string;
  prescribedSets: number;
  prescribedRepetitions: number;
  prescribedRestSeconds: number;
  prescribedInstructions: string | null;
  status: 'pending' | 'active' | 'completed' | 'skipped';
}

export interface KioskSession {
  sessionId: string;
  status: 'active';
  startedAt: string | null;
  patientDisplayName: string;
  exercises: KioskSessionExercise[];
}

export type KioskView =
  | { kind: 'loading' }
  | { kind: 'config-error'; message: string }
  | { kind: 'signed-out' }
  | { kind: 'not-kiosk' }
  | { kind: 'ready' }
  | { kind: 'connected'; session: KioskSession }
  | { kind: 'error'; message: string };

export type ExerciseAction = 'start_exercise' | 'complete_exercise' | 'skip_exercise';
export type SessionAction = 'complete_session' | 'end_session';

export type SessionUpdateRequest =
  | { action: 'start_exercise' | 'skip_exercise'; sessionId: string; sequenceNumber: number }
  | {
      action: 'complete_exercise';
      sessionId: string;
      sequenceNumber: number;
      setsCompleted: number;
      repetitionsCompleted: number;
    }
  | { action: SessionAction; sessionId: string };

export interface SessionUpdateResult {
  status: string;
  already: boolean;
  completedExercises: number | null;
  skippedExercises: number | null;
  totalExercises: number | null;
}

export type SessionUpdateResponse =
  | { ok: true; result: SessionUpdateResult }
  | { ok: false; message: string; code: string | null };
