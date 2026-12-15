import { useCallback, useEffect, useRef, useState } from 'react';

import { adminAllowedDuring } from '../admin/visibility';
import type { ScoredBout } from '../execution/aiScores';
import { useAssistantContext, useVoiceCommands } from '../voice/registry';

import { CURRENT_PROGRESS_SOURCE, type ProgressSource } from '../execution/exerciseProgress';
import { confirmedResult, type RecordedResult } from '../execution/exerciseResults';
import { afterSkip, currentExercise, isLastOpen, isOpen, nextStep, withStatus } from '../execution/sessionFlow';
import { dose, exerciseTitle } from '../lib/format';
import { monitorConfig } from '../monitoring/env';
import type { BoutResult } from '../monitoring/boutAnalysis';
import type { Bout } from '../monitoring/bouts';
import { recordBoutScore, updateSession } from '../services/kiosk';
import type { BoutSaveOutcome } from '../monitoring/boutSave';
import type { KioskSession, KioskSessionExercise, SessionUpdateRequest, SessionUpdateResult } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { Countdown } from './Countdown';
import { ExerciseImage } from './ExerciseImage';
import { ExerciseResultScreen } from './ExerciseResultScreen';
import { ExecuteScreen, PrepareScreen, type SetDecision } from './ExerciseScreens';
import type { SetVerification } from '../monitoring/setVerification';
import { Icon } from './Icon';
import { SessionSummary } from './SessionSummary';

type Phase =
  | { kind: 'overview' }
  | { kind: 'prepare' }
  | { kind: 'countdown' }
  | { kind: 'exercise' }
  | { kind: 'result'; exercise: KioskSessionExercise; index: number; result: RecordedResult | null }
  | { kind: 'complete'; completed: number; skipped: number; total: number };

type Confirm = { kind: 'skip'; sequenceNumber: number } | { kind: 'end' } | { kind: 'plan' } | null;

const SESSION_GONE = new Set(['session_not_active', 'session_not_available']);

interface Props {
  session: KioskSession;
  onClosed: () => void;
  onAdminAllowedChange?: (allowed: boolean) => void;
  onSessionComplete?: (sessionId: string) => void;
}

export function SessionRunner({ session, onClosed, onAdminAllowedChange, onSessionComplete }: Props) {
  const [exercises, setExercises] = useState(session.exercises);
  const [phase, setPhase] = useState<Phase>({ kind: 'overview' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [results, setResults] = useState<Record<number, RecordedResult>>({});
  const inFlight = useRef(false);

  const [boutConfig] = useState(() => monitorConfig());
  const boutsEnabled = boutConfig.bouts;
  const [lastBout, setLastBout] = useState<{ bout: Bout; result: BoutResult; save?: BoutSaveOutcome | 'saving' } | null>(null);
  const [boutScores, setBoutScores] = useState<Record<number, ScoredBout[]>>({});
  const [pendingBouts, setPendingBouts] = useState<Record<number, number>>({});
  const [, setSetChecks] = useState<Record<number, { verification: SetVerification; decision: SetDecision }[]>>({});
  const saveSetCheck = (exercise: KioskSessionExercise, verification: SetVerification, decision: SetDecision) => {
    setSetChecks((known) => ({ ...known, [exercise.sequenceNumber]: [...(known[exercise.sequenceNumber] ?? []), { verification, decision }] }));
  };
  const saveBout = (exercise: KioskSessionExercise, bout: Bout, result: BoutResult) => {
    const sessionId = session.sessionId;
    setLastBout({ bout, result, save: 'saving' });
    setBoutScores((known) => ({ ...known, [exercise.sequenceNumber]: [...(known[exercise.sequenceNumber] ?? []), { bout, result }] }));
    void (async () => {
      let save: BoutSaveOutcome;
      try {
        save = await recordBoutScore(sessionId, exercise.sequenceNumber, bout.setNumber, bout.boutNumber, result);
      } catch {
        save = { saved: false, reason: 'unknown', attempts: 1 };
      }
      if (!save.saved) {
        console.warn('MIRA: bout score not saved', {
          exercise: exercise.sequenceNumber, set: bout.setNumber, bout: bout.boutNumber, reason: save.reason, attempts: save.attempts,
        });
      }
      setLastBout((shown) => (shown && shown.bout === bout ? { ...shown, save } : shown));
    })();
  };

  const current = currentExercise(exercises);
  const total = exercises.length;
  const position = current ? exercises.indexOf(current) + 1 : total;

  const setStatus = (sequenceNumber: number, status: KioskSessionExercise['status']) =>
    setExercises((list) => withStatus(list, sequenceNumber, status));

  const send = useCallback(
    async (request: SessionUpdateRequest): Promise<SessionUpdateResult | null | undefined> => {
      if (inFlight.current) return undefined;
      inFlight.current = true;
      setBusy(true);
      setError(null);
      try {
        const response = await updateSession(request);
        if (response.ok) return response.result;
        if (response.code && SESSION_GONE.has(response.code)) setGone(true);
        setError(response.message);
        return null;
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [],
  );

  useEffect(() => {
    onAdminAllowedChange?.(gone || adminAllowedDuring(phase.kind));
    return () => onAdminAllowedChange?.(true);
  }, [phase.kind, gone, onAdminAllowedChange]);

  const sessionComplete = phase.kind === 'complete';
  useEffect(() => {
    if (sessionComplete) onSessionComplete?.(session.sessionId);
  }, [sessionComplete, onSessionComplete, session.sessionId]);

  const startExercise = useCallback(() => setPhase({ kind: 'exercise' }), []);
  const cancelCountdown = useCallback(() => setPhase({ kind: 'prepare' }), []);

  async function advance(remaining: KioskSessionExercise[], onFailure: 'stay' | 'overview' = 'overview') {
    if (nextStep(remaining) === 'next-exercise') {
      setPhase({ kind: 'prepare' });
      return;
    }
    const result = await send({ action: 'complete_session', sessionId: session.sessionId });
    if (result === undefined) return;
    if (!result) {
      if (onFailure === 'overview') setPhase({ kind: 'overview' });
      return;
    }
    const completed = remaining.filter((item) => item.status === 'completed').length;
    const skipped = remaining.filter((item) => item.status === 'skipped').length;
    setPhase({
      kind: 'complete',
      completed: result.completedExercises ?? completed,
      skipped: result.skippedExercises ?? skipped,
      total: result.totalExercises ?? remaining.length,
    });
  }

  async function begin() {
    if (!current) return;
    const result = await send({ action: 'start_exercise', sessionId: session.sessionId, sequenceNumber: current.sequenceNumber });
    if (!result) return;
    setStatus(current.sequenceNumber, 'active');
    setPhase({ kind: 'countdown' });
  }

  async function complete(
    values: { setsCompleted: number; repetitionsCompleted: number },
    source: ProgressSource = CURRENT_PROGRESS_SOURCE,
  ) {
    if (!current || phase.kind !== 'exercise') return;
    const exercise = current;
    const response = await send({
      action: 'complete_exercise',
      sessionId: session.sessionId,
      sequenceNumber: exercise.sequenceNumber,
      ...values,
    });
    if (!response) return;
    const result = confirmedResult(exercise, values, response, source);
    if (result) setResults((known) => ({ ...known, [exercise.sequenceNumber]: result }));
    setExercises((list) => withStatus(list, exercise.sequenceNumber, 'completed'));
    setPhase({ kind: 'result', exercise: { ...exercise, status: 'completed' }, index: position, result });
  }

  async function skip(sequenceNumber: number) {
    setConfirm(null);
    const result = await send({ action: 'skip_exercise', sessionId: session.sessionId, sequenceNumber });
    if (!result) return;
    const next = withStatus(exercises, sequenceNumber, 'skipped');
    setExercises(next);
    setPhase({ kind: afterSkip(next) });
  }

  async function end() {
    setConfirm(null);
    const result = await send({ action: 'end_session', sessionId: session.sessionId });
    if (result) onClosed();
  }

  const secondary = {
    busy,
    onSkip: () => current && setConfirm({ kind: 'skip', sequenceNumber: current.sequenceNumber }),
    onEnd: () => setConfirm({ kind: 'end' }),
  };

  const showsPlan =
    !gone &&
    phase.kind !== 'complete' &&
    phase.kind !== 'result' &&
    !((phase.kind === 'countdown' || phase.kind === 'exercise' || phase.kind === 'prepare') && current);
  useVoiceCommands([
    { id: 'continue-session', run: () => setPhase({ kind: 'prepare' }), enabled: showsPlan && !!current && !busy },
    { id: 'finish-session', run: () => void advance(exercises), enabled: showsPlan && !current && !busy },
    { id: 'end-session', run: secondary.onEnd, enabled: showsPlan && !busy, confirm: 'end the session' },
  ]);
  const startedAtMs = session.startedAt === null ? NaN : Date.parse(session.startedAt);
  useAssistantContext(
    gone || phase.kind === 'complete'
      ? null
      : {
          screen: 'session plan',
          plan: {
            firstName: session.patientDisplayName.trim().split(/\s+/)[0] || null,
            startedAtMs: Number.isFinite(startedAtMs) ? startedAtMs : null,
            exercises: exercises.map((exercise) => {
              const scored = [...(boutScores[exercise.sequenceNumber] ?? [])].reverse().find((item) => item.result.scored)?.result;
              return {
                name: exerciseTitle(exercise),
                sets: exercise.prescribedSets,
                reps: exercise.prescribedRepetitions,
                restSeconds: exercise.prescribedRestSeconds,
                instructions: exercise.instructions || exercise.description,
                therapist: exercise.prescribedInstructions,
                status: exercise.status,
                score: scored?.scored ? scored.ts : null,
              };
            }),
          },
        },
  );

  let screen;
  if (gone) {
    screen = (
      <main className="screen screen-center">
        <div className="card status-card">
          <h1 className="title">Session no longer active</h1>
          <p className="message message-info">This session has ended or is no longer available on this MIRA device.</p>
          <button className="btn btn-primary btn-lg" onClick={onClosed}>
            Return to Start <Icon name="arrowRight" />
          </button>
        </div>
      </main>
    );
  } else if (phase.kind === 'complete') {
    screen = (
      <SessionSummary
        sessionId={session.sessionId}
        exercises={exercises}
        results={results}
        completed={phase.completed}
        skipped={phase.skipped}
        total={phase.total}
        onFinish={onClosed}
      />
    );
  } else if (phase.kind === 'result') {
    screen = (
      <ExerciseResultScreen
        exercise={phase.exercise}
        index={phase.index}
        total={total}
        result={phase.result}
        isLast={nextStep(exercises) === 'complete-session'}
        scores={boutsEnabled ? (boutScores[phase.exercise.sequenceNumber] ?? []) : undefined}
        pending={pendingBouts[phase.exercise.sequenceNumber] ?? 0}
        busy={busy}
        error={error}
        onContinue={() => void advance(exercises, 'stay')}
      />
    );
  } else if (phase.kind === 'countdown' && current) {
    screen = (
      <Countdown exercise={current} index={position} total={total} onDone={startExercise} onCancel={cancelCountdown} />
    );
  } else if (phase.kind === 'exercise' && current) {
    screen = (
      <ExecuteScreen
        key={current.sequenceNumber}
        exercise={current}
        index={position}
        total={total}
        error={error}
        onComplete={(values, source) => void complete(values, source)}
        onBoutResult={boutsEnabled ? (bout, result) => saveBout(current, bout, result) : undefined}
        onBoutPending={(change) => setPendingBouts((known) => ({ ...known, [current.sequenceNumber]: (known[current.sequenceNumber] ?? 0) + change }))}
        onSetVerification={boutConfig.setVerification ? (verification, decision) => saveSetCheck(current, verification, decision) : undefined}
        scores={boutScores[current.sequenceNumber] ?? []}
        lastBout={lastBout}
        onPlan={() => setConfirm({ kind: 'plan' })}
        {...secondary}
      />
    );
  } else if (phase.kind === 'prepare' && current) {
    screen = (
      <PrepareScreen
        exercise={current}
        index={position}
        total={total}
        error={error}
        onBegin={() => void begin()}
        onBackToPlan={() => setPhase({ kind: 'overview' })}
        {...secondary}
      />
    );
  } else {
    const started = exercises.some((item) => item.status !== 'pending');
    screen = (
      <main className="screen plan">
        <div className="plan-main">
          <h1 className="far-name plan-title">
            {started ? 'Welcome back' : 'Welcome'}, {session.patientDisplayName}
          </h1>
          <ol className="plan-list">
            {exercises.map((exercise) => {
              const isCurrent = exercise === current;
              const body = (
                <>
                  <span className={`plan-number plan-number-${exercise.status}`} aria-hidden>
                    {exercise.sequenceNumber}
                  </span>
                  <ExerciseImage code={exercise.code} className="plan-thumb" />
                  <span className="plan-text">
                    <span className="plan-name">{exerciseTitle(exercise)}</span>
                  </span>
                  {isOpen(exercise) ? (
                    <span className="plan-dose">
                      {exercise.prescribedSets} × {exercise.prescribedRepetitions}
                    </span>
                  ) : (
                    <span className={`plan-status plan-status-${exercise.status}`}>
                      <Icon name={exercise.status === 'completed' ? 'checkCircle' : 'skip'} />
                      {exercise.status === 'completed' ? 'Done' : 'Skipped'}
                    </span>
                  )}
                </>
              );
              return (
                <li key={exercise.sequenceNumber} className={`plan-row plan-row-${exercise.status}${isCurrent ? ' plan-row-current' : ''}`}>
                  {isCurrent ? (
                    <button
                      className="card plan-item plan-item-current"
                      onClick={() => setPhase({ kind: 'prepare' })}
                      disabled={busy}
                      aria-label={`Exercise ${exercise.sequenceNumber} of ${total}: ${exerciseTitle(exercise)}, ${dose(exercise)}. Open.`}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="card plan-item">{body}</div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <footer className="action-bar">
          {error ? (
            <p className="message message-error action-bar-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="btn btn-outline btn-lg action-secondary" onClick={secondary.onEnd} disabled={busy}>
            <Icon name="xCircle" /> End Session
          </button>
          {current ? (
            <button className="btn btn-primary btn-lg action-primary" onClick={() => setPhase({ kind: 'prepare' })} disabled={busy}>
              {started ? 'Continue Session' : 'Start Session'} <Icon name="arrowRight" />
            </button>
          ) : (
            <button className="btn btn-primary btn-lg action-primary" onClick={() => void advance(exercises)} disabled={busy}>
              {busy ? 'Saving…' : 'Finish Session'} <Icon name="arrowRight" />
            </button>
          )}
        </footer>
      </main>
    );
  }

  return (
    <>
      {screen}
      {confirm?.kind === 'skip' ? (
        <ConfirmDialog
          title="Skip this exercise?"
          message={
            isLastOpen(exercises, confirm.sequenceNumber)
              ? 'This is the last exercise. You can finish the session on the next screen.'
              : 'You can continue with the remaining exercises.'
          }
          cancelLabel="Cancel"
          confirmLabel="Skip Exercise"
          onCancel={() => setConfirm(null)}
          onConfirm={() => void skip(confirm.sequenceNumber)}
        />
      ) : null}
      {confirm?.kind === 'plan' ? (
        <ConfirmDialog
          title="Go back to the plan?"
          message="This exercise will start again from the first set when you return."
          cancelLabel="Stay Here"
          confirmLabel="Go to Plan"
          onCancel={() => setConfirm(null)}
          onConfirm={() => {
            setConfirm(null);
            setPhase({ kind: 'overview' });
          }}
        />
      ) : null}
      {confirm?.kind === 'end' ? (
        <ConfirmDialog
          title="End this session?"
          message="The current rehabilitation session will be marked as cancelled. Exercises already completed stay recorded."
          cancelLabel="Continue Session"
          confirmLabel="End Session"
          destructive
          onCancel={() => setConfirm(null)}
          onConfirm={() => void end()}
        />
      ) : null}
    </>
  );
}
