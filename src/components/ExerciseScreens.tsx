import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';

import {
  allSetsDone,
  initialProgress,
  progressReducer,
  setTargetReached,
  type ExerciseProgress,
  type ProgressEvent,
  type ProgressSource,
} from '../execution/exerciseProgress';
import { completionValues } from '../execution/exerciseResults';
import { REST_END_CUES, repetitionCues, setCompleteCues } from '../execution/liveCues';
import { afterSetComplete, formatRest, MAX_REST_SECONDS, secondsLeft } from '../execution/restBetweenSets';
import { dose, exerciseTitle } from '../lib/format';
import { largeSteps } from '../lib/stepShow';
import { instructionSteps } from '../lib/videoMedia';
import { SAY_DONE_TEXT, SET_COMPLETE_TEXT } from '../monitoring/cameraReps';
import { analyzeBout, checkExercise, type BoutResult, type ExerciseCheck } from '../monitoring/boutAnalysis';
import type { BoutSaveOutcome } from '../monitoring/boutSave';
import {
  boutsPerSet,
  boutWarningText,
  doneAllowed,
  finishBouts,
  holdExpired,
  observeRepetitions,
  stallCheckDue,
  startBouts,
  STALL_MS,
  WarningGate,
  type Bout,
  type BoutTracker,
  type HeldWarning,
} from '../monitoring/bouts';
import { monitorConfig } from '../monitoring/env';
import { HINT_TEXT, LIVE_HINT_MS, PREPARE_HINT_MS, visibilityIssue, type JointVisibility } from '../monitoring/jointVisibility';
import {
  acceptedBouts,
  newAttemptId,
  REPEAT_PREPARE_TEXT,
  verificationSpeech,
  verifySet,
  type AnalysedBout,
  type SetVerification,
} from '../monitoring/setVerification';
import { EXERCISE_CODES, type ExerciseCode } from '../monitoring/types';
import { useJointVisibility } from '../monitoring/useJointVisibility';
import { useActivityMonitor } from '../monitoring/useActivityMonitor';
import { useCameraReps } from '../monitoring/useCameraReps';
import type { KioskSessionExercise } from '../types';
import { browserSpeechEngine, buildSpokenSegments, SpokenGuidanceController } from '../speech/spokenGuidance';
import { useSpokenGuidance } from '../speech/useSpokenGuidance';
import { useAssistantContext, useVoiceCommands } from '../voice/registry';
import { scoreSpeech } from '../execution/scoreSpeech';
import { BigDose } from './BigDose';
import { ExerciseImage } from './ExerciseImage';
import { ExerciseVideo } from './ExerciseVideo';
import { Icon } from './Icon';
import { MonitorDebugOverlay } from './MonitorDebugOverlay';
import { MonitorDevPanel } from './MonitorDevPanel';
import { MonitorNotice } from './MonitorNotice';
import { EXERCISE_LABELS, type ScoredBout } from '../execution/aiScores';
import { AiScoreCard, MovementQualityCard, SourceTag } from './ProgressParts';
import { CheckingPanel, DecisionPanel, DemoPanel } from './SetVerificationPanel';
import { SpokenGuidance } from './SpokenGuidance';
import { StepShow } from './StepShow';
import { VisibilityPanel } from './VisibilityFigure';

const MORE_REST_MS = 30_000;

function seenBy(visibility: JointVisibility | null): { ok: boolean; hint: string } | null {
  const issue = visibility ? visibilityIssue(visibility) : null;
  return issue === null ? null : { ok: issue === 'ok', hint: HINT_TEXT[issue] };
}

interface Position {
  index: number;
  total: number;
}

interface SecondaryActions {
  busy: boolean;
  onSkip: () => void;
  onEnd: () => void;
}

interface PrepareProps extends Position, SecondaryActions {
  exercise: KioskSessionExercise;
  error: string | null;
  onBegin: () => void;
  onBackToPlan: () => void;
}

export function PrepareScreen({ exercise, index, total, busy, error, onBegin, onSkip, onBackToPlan }: PrepareProps) {
  const resuming = exercise.status === 'active';
  const steps = useMemo(
    () =>
      largeSteps([
        ...instructionSteps(exercise.instructions || exercise.description),
        ...(exercise.prescribedInstructions ? instructionSteps(`From your therapist: ${exercise.prescribedInstructions}`) : []),
      ]),
    [exercise.instructions, exercise.description, exercise.prescribedInstructions],
  );
  const segments = useMemo(() => buildSpokenSegments(exercise), [exercise]);
  const speech = useSpokenGuidance(segments);
  const withSilence = (action: () => void) => () => {
    speech.stop();
    action();
  };
  useVoiceCommands([
    { id: 'ready', run: withSilence(onBegin), enabled: !busy },
    { id: 'back-to-plan', run: withSilence(onBackToPlan), enabled: !busy },
    { id: 'skip-exercise', run: withSilence(onSkip), enabled: !busy, confirm: 'skip this exercise' },
    { id: 'play-audio', run: speech.listen, enabled: speech.supported && speech.hasContent && !speech.speaking },
    { id: 'stop-audio', run: speech.stop, enabled: speech.speaking },
  ]);
  const vis = useJointVisibility(true, PREPARE_HINT_MS);
  useAssistantContext({ screen: 'exercise instructions', exercise: exerciseTitle(exercise), seen: seenBy(vis.visibility) });
  return (
    <main className="screen prep">
      <header className="prep-head">
        <h1 className="far-name">{exerciseTitle(exercise)}</h1>
        <p className="far-position">
          {index} of {total}
        </p>
      </header>

      <section className="prep-media" aria-label="Demonstration">
        <ExerciseVideo key={exercise.code} code={exercise.code} name={exerciseTitle(exercise)} />
        {vis.visibility ? (
          <VisibilityPanel visibility={vis.visibility} hint={vis.hint} ready={vis.ready} size="small" />
        ) : null}
      </section>

      <section className="card prep-info" aria-label={`${exerciseTitle(exercise)}: ${dose(exercise)}`}>
        <BigDose exercise={exercise} />
        <StepShow steps={steps} />
      </section>

      <footer className="action-bar">
        {error ? (
          <p className="message message-error action-bar-error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-outline btn-lg" onClick={withSilence(onBackToPlan)} disabled={busy} aria-label="Back to the plan">
          <Icon name="arrowLeft" />
        </button>
        <button className="btn btn-outline btn-lg" onClick={withSilence(onSkip)} disabled={busy}>
          <Icon name="skip" /> Skip
        </button>
        <SpokenGuidance
          supported={speech.supported}
          hasContent={speech.hasContent}
          speaking={speech.speaking}
          unavailable={speech.unavailable}
          onListen={speech.listen}
          onStop={speech.stop}
        />
        <button className="btn btn-primary btn-lg action-primary" onClick={withSilence(onBegin)} disabled={busy}>
          {busy ? 'Please wait…' : resuming ? 'Resume' : 'I’m Ready'} <Icon name="arrowRight" />
        </button>
      </footer>
    </main>
  );
}

function DevProgressControls({
  progress,
  dispatch,
  busy,
  onSetDone,
  onCompleteExercise,
  mode = 'manual',
  showUndo = false,
}: {
  progress: ExerciseProgress;
  dispatch: (event: ProgressEvent) => void;
  busy: boolean;
  onSetDone: () => void;
  onCompleteExercise: () => void;
  mode?: 'manual' | 'camera';
  showUndo?: boolean;
}) {
  const done = allSetsDone(progress);
  const reached = setTargetReached(progress);
  return (
    <section className="dev-controls" aria-label={mode === 'camera' ? 'Camera count corrections' : 'Development controls'}>
      {!done ? (
        <p className="set-complete-prompt" role="status">
          {SAY_DONE_TEXT}
        </p>
      ) : null}
      <div className="dev-buttons">
        {!done && showUndo ? (
          <button
            className="btn btn-outline"
            onClick={() => dispatch({ type: 'repetition_undo' })}
            disabled={busy || progress.repetitionsInSet === 0}
            aria-label="Remove one repetition"
          >
            −1
          </button>
        ) : null}
        {!done && !reached ? (
          <button
            className="btn btn-outline"
            onClick={() => dispatch({ type: 'repetition' })}
            disabled={busy}
            aria-label={mode === 'camera' ? 'Add one repetition' : undefined}
          >
            {mode === 'camera' ? '+1' : '+ Repetition'}
          </button>
        ) : null}
        {!done ? (
          <button className="btn btn-primary" onClick={onSetDone} disabled={busy}>
            Done
          </button>
        ) : null}
        {done ? (
          <button className="btn btn-success" onClick={onCompleteExercise} disabled={busy}>
            {busy ? 'Saving…' : 'Complete Exercise'}
          </button>
        ) : null}
      </div>
    </section>
  );
}

export type SetDecision = 'accepted' | 'repeat' | 'continue' | 'cancelled';

interface Attempt {
  id: string;
  setNumber: number;
  attemptNumber: number;
  analysed: AnalysedBout[];
  closed: boolean;
  repeated?: boolean;
}

type VerifyView =
  | { stage: 'checking' }
  | { stage: 'decision'; verification: SetVerification; attempt: Attempt; demo: boolean };

const isExerciseCode = (code: string): code is ExerciseCode => (EXERCISE_CODES as readonly string[]).includes(code);

interface ExecuteProps extends Position, SecondaryActions {
  exercise: KioskSessionExercise;
  error: string | null;
  onBoutResult?: (bout: Bout, result: BoutResult) => void;
  onBoutPending?: (change: 1 | -1) => void;
  onSetVerification?: (verification: SetVerification, decision: SetDecision) => void;
  scores?: readonly ScoredBout[];
  onPlan?: () => void;
  lastBout?: { bout: Bout; result: BoutResult; save?: BoutSaveOutcome | 'saving' } | null;
  onComplete: (values: { setsCompleted: number; repetitionsCompleted: number }, source: ProgressSource) => void;
}

export function ExecuteScreen({
  exercise,
  index,
  total,
  busy,
  error,
  onComplete,
  onSkip,
  onEnd,
  onBoutResult,
  onBoutPending,
  onSetVerification,
  scores = [],
  lastBout = null,
  onPlan,
}: ExecuteProps) {
  const [progress, dispatch] = useReducer(
    progressReducer,
    initialProgress(exercise.prescribedSets, exercise.prescribedRepetitions),
  );
  const done = allSetsDone(progress);
  const reached = setTargetReached(progress);
  const displaySet = Math.min(progress.currentSet, progress.prescribedSets);

  const [rest, setRest] = useState<{ endsAtMs: number | null } | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const resting = rest !== null;
  const [verify, setVerify] = useState<VerifyView | null>(null);
  const [watching, setWatching] = useState(false);
  const [held, setHeld] = useState(false);
  const idle = watching || held;

  const [gate] = useState(() => new WarningGate());
  const monitor = useActivityMonitor(exercise, { paused: resting || verify !== null || idle, gate });

  const [cues] = useState(() => new SpokenGuidanceController(browserSpeechEngine(), () => undefined));
  const [scoreVoice] = useState(() => browserSpeechEngine());
  useEffect(() => () => cues.stop(), [cues]);

  const progressRef = useRef(progress);
  const promptedSetRef = useRef<number | null>(null);
  const spokenRef = useRef(false);
  const [usedCamera, setUsedCamera] = useState(false);
  const [corrected, setCorrected] = useState(false);
  useEffect(() => {
    progressRef.current = progress;
  });

  const boutsOn = onBoutResult !== undefined;
  const [boutConfig] = useState(() => monitorConfig());
  const trackerRef = useRef<BoutTracker>(startBouts(1, 0));
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const mountedRef = useRef(false);
  const heldRef = useRef<HeldWarning | null>(null);
  const [boutNotice, setBoutNotice] = useState<{ text: string; sinceMs: number } | null>(null);
  const stallRef = useRef<{ lastCheckMs: number | null; inFlight: boolean }>({ lastCheckMs: null, inFlight: false });
  const [lastStall, setLastStall] = useState<ExerciseCheck | null>(null);
  const expectedCode = [exercise].map(({ code }) => (isExerciseCode(code) ? code : null))[0] ?? null;
  const verifyOn = boutsOn && boutConfig.setVerification && expectedCode !== null;
  const attemptRef = useRef<Attempt>({ id: newAttemptId(), setNumber: 1, attemptNumber: 1, analysed: [], closed: false });
  const verifyRef = useRef<VerifyView | null>(null);
  const showVerify = (view: VerifyView | null) => {
    verifyRef.current = view;
    setVerify(view);
  };
  useEffect(() => {
    verifyRef.current = verify;
  });
  const vis = useJointVisibility(!busy && !done && verify === null, resting ? PREPARE_HINT_MS : LIVE_HINT_MS, !resting);
  const onVerificationRef = useRef(onSetVerification);
  useEffect(() => {
    onVerificationRef.current = onSetVerification;
  });
  useEffect(
    () => () => {
      const view = verifyRef.current;
      if (view?.stage === 'decision' && !view.attempt.closed) onVerificationRef.current?.({ ...view.verification, outcome: 'cancelled', reason: 'cancelled', scoreEligible: false }, 'cancelled');
    },
    [],
  );
  useEffect(() => {
    mountedRef.current = true;
    trackerRef.current = startBouts(progressRef.current.currentSet, Date.now());
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const holdWarning = useCallback(
    (spanStartMs: number) => {
      const now = Date.now();
      if (!mountedRef.current || heldRef.current || !gate.allow(now, spanStartMs)) return;
      heldRef.current = { text: boutWarningText(exercise.name), sinceMs: now };
    },
    [gate, exercise.name],
  );
  const releaseWarning = useCallback((): string[] => {
    const held = heldRef.current;
    if (!held) return [];
    heldRef.current = null;
    setBoutNotice({ text: held.text, sinceMs: Date.now() });
    return [held.text];
  }, []);

  const sendBout = (bout: Bout) => {
    const report = onBoutResult;
    if (!report) return;
    const attempt = attemptRef.current;
    onBoutPending?.(1);
    queueRef.current = queueRef.current
      .then(async () => {
        const result = await analyzeBout(boutConfig.feedUrl, exercise, bout.startMs, bout.endMs);
        if (verifyOn) {
          if (attempt.repeated) return;
          if (!attempt.closed && mountedRef.current) {
            attempt.analysed.push({ bout, result });
            if (result.check.result === 'different_exercise') holdWarning(bout.startMs);
            return;
          }
        }
        report(bout, result);
        const line = scoreSpeech(result);
        if (line && mountedRef.current && scoreVoice) scoreVoice.speak(line, { onEnd: () => undefined, onError: () => undefined });
        if (result.check.result === 'different_exercise') holdWarning(bout.startMs);
      })
      .catch(() => undefined)
      .finally(() => onBoutPending?.(-1));
  };
  const trackBouts = (next: ExerciseProgress) => {
    if (!boutsOn) return;
    const observed = observeRepetitions(trackerRef.current, next.repetitionsInSet, Date.now());
    trackerRef.current = observed.tracker;
    observed.bouts.forEach(sendBout);
  };

  const camera = useCameraReps(exercise, !done && !reached && !resting && !idle, (n) => {
    const before = progressRef.current;
    let next = before;
    for (let i = 0; i < n; i++) next = progressReducer(next, { type: 'repetition' });
    const added = next.totalRepetitions - before.totalRepetitions;
    if (added <= 0) return;
    for (let i = 0; i < added; i++) dispatch({ type: 'repetition' });
    progressRef.current = next;
    setUsedCamera(true);
    trackBouts(next);
    const said = repetitionCues(next, spokenRef.current);
    if (said.prompted) promptedSetRef.current = next.currentSet;
    const spoken = [...releaseWarning(), ...said.cues];
    if (spoken.length > 0) cues.speak(spoken);
  });
  useEffect(() => {
    spokenRef.current = camera.spokenCount;
  });

  useEffect(() => {
    if (!camera.enabled || done || !reached || promptedSetRef.current === progress.currentSet) return;
    promptedSetRef.current = progress.currentSet;
    cues.speak([SET_COMPLETE_TEXT]);
  }, [camera.enabled, done, reached, progress.currentSet, cues]);

  const applyEvent = (event: ProgressEvent): boolean => {
    if (verifyRef.current) return false;
    const current = progressRef.current;
    const next = progressReducer(current, event);
    if (next === current) return false;
    progressRef.current = next;
    if (camera.enabled && (event.type === 'repetition' || event.type === 'repetition_undo')) setCorrected(true);
    dispatch(event);
    if (event.type === 'repetition' || event.type === 'repetition_undo') {
      trackBouts(next);
      const held = event.type === 'repetition' ? releaseWarning() : [];
      if (held.length > 0) cues.speak(held);
      return true;
    }
    return true;
  };
  const countedRef = useRef(true);
  const closeSet = (lead: string[]) => {
    const event: ProgressEvent = { type: 'set_done', counted: countedRef.current };
    if (!countedRef.current && progressRef.current.repetitionsInSet < progressRef.current.prescribedRepetitions) setCorrected(true);
    const next = progressReducer(progressRef.current, event);
    progressRef.current = next;
    dispatch(event);
    finishSet(next, lead);
  };
  const completeSet = () => {
    const current = progressRef.current;
    const now = Date.now();
    if (verifyRef.current || allSetsDone(current) || !doneAllowed(trackerRef.current, current.repetitionsInSet, now)) return;
    countedRef.current = current.repetitionsInSet > 0 && (camera.source === 'camera' || setTargetReached(current));
    if (boutsOn) {
      const last = finishBouts(trackerRef.current, current.prescribedRepetitions, countedRef.current, now);
      trackerRef.current = last.tracker;
      last.bouts.forEach(sendBout);
    }
    if (verifyOn) {
      beginVerification();
      return;
    }
    closeSet([]);
  };
  const finishSet = (next: ExerciseProgress, lead: string[]) => {
    const now = Date.now();
    attemptRef.current = { id: newAttemptId(), setNumber: next.currentSet, attemptNumber: 1, analysed: [], closed: false };
    trackerRef.current = startBouts(next.currentSet, now);
    stallRef.current.lastCheckMs = null;
    camera.rebaseline();
    const after = afterSetComplete(next, exercise.prescribedRestSeconds);
    if (after.kind === 'rest') {
      setNowMs(now);
      setRest({ endsAtMs: now + after.seconds * 1000 });
    } else if (after.kind === 'next-set' && vis.enabled) {
      setRest({ endsAtMs: null });
    }
    const said = [...lead, ...releaseWarning(), ...setCompleteCues(after)];
    if (said.length > 0) cues.speak(said);
  };
  const names = (v: SetVerification) => ({
    expected: exerciseTitle(exercise),
    predicted: v.predictedExercise && v.predictedExercise !== v.expectedExercise ? (EXERCISE_LABELS[v.predictedExercise] ?? null) : null,
  });
  const finalise = (attempt: Attempt, v: SetVerification, decision: SetDecision) => {
    if (attempt.closed) return [];
    attempt.closed = true;
    attempt.repeated = decision === 'repeat';
    const kept = decision === 'repeat' ? [] : acceptedBouts(v, attempt.analysed);
    if (onBoutResult) kept.forEach((a) => onBoutResult(a.bout, a.result));
    onSetVerification?.(v, decision);
    return kept;
  };
  const beginVerification = () => {
    const attempt = attemptRef.current;
    const expected = expectedCode;
    if (!expected) return;
    heldRef.current = null;
    setBoutNotice(null);
    cues.stop();
    showVerify({ stage: 'checking' });
    const progressAtEnd = progressRef.current;
    let timer = 0;
    const timedOut = new Promise<boolean>((resolve) => {
      timer = window.setTimeout(() => resolve(true), boutConfig.verifyTimeoutMs);
    });
    void Promise.race([queueRef.current.then(() => false), timedOut]).then((late) => {
      window.clearTimeout(timer);
      if (!mountedRef.current || attempt !== attemptRef.current || attempt.closed) return;
      const v = verifySet({
        expected,
        attemptId: attempt.id,
        setNumber: attempt.setNumber,
        attemptNumber: attempt.attemptNumber,
        repetitions: progressAtEnd.repetitionsInSet,
        analysed: [...attempt.analysed],
        expectedBouts: boutsPerSet(progressAtEnd.repetitionsInSet),
        manualCount: camera.source !== 'camera',
        timedOut: late,
      });
      if (v.outcome === 'verified') {
        const kept = finalise(attempt, v, 'accepted');
        showVerify(null);
        const last = [...kept].reverse().find((a) => a.result.scored);
        const line = last ? scoreSpeech(last.result) : null;
        closeSet(line ? [verificationSpeech(v, names(v)), line] : [verificationSpeech(v, names(v))]);
        return;
      }
      if (v.outcome !== 'wrong_exercise' && v.outcome !== 'mixed_exercise') {
        finalise(attempt, v, 'continue');
        showVerify(null);
        closeSet([verificationSpeech(v, names(v))]);
        return;
      }
      showVerify({ stage: 'decision', verification: v, attempt, demo: false });
      cues.speak([verificationSpeech(v, names(v))]);
    });
  };
  const continueUnverified = () => {
    const view = verifyRef.current;
    if (view?.stage !== 'decision') return;
    finalise(view.attempt, view.verification, 'continue');
    showVerify(null);
    cues.stop();
    closeSet([]);
  };
  const repeatSet = () => {
    const view = verifyRef.current;
    if (view?.stage !== 'decision') return;
    finalise(view.attempt, view.verification, 'repeat');
    showVerify(null);
    cues.stop();
    const next = progressReducer(progressRef.current, { type: 'set_retry' });
    progressRef.current = next;
    dispatch({ type: 'set_retry' });
    attemptRef.current = {
      id: newAttemptId(),
      setNumber: view.attempt.setNumber,
      attemptNumber: view.attempt.attemptNumber + 1,
      analysed: [],
      closed: false,
    };
    trackerRef.current = startBouts(next.currentSet, Date.now());
    stallRef.current.lastCheckMs = null;
    promptedSetRef.current = null;
    camera.rebaseline();
    setRest({ endsAtMs: null });
    cues.speak([REPEAT_PREPARE_TEXT]);
  };
  const setDemo = (demo: boolean) => {
    cues.stop();
    const view = verifyRef.current;
    if (view?.stage === 'decision') showVerify({ ...view, demo });
  };
  const handleEvent = (event: ProgressEvent) => {
    applyEvent(event);
  };
  const live = !busy && !done && !resting && verify === null;
  const restartClock = () => {
    const now = Date.now();
    trackerRef.current = { ...trackerRef.current, startMs: now, lastProgressMs: now };
  };
  const restLonger = () => {
    const now = Date.now();
    setRest((r) => (r && r.endsAtMs !== null ? { endsAtMs: Math.min(Math.max(r.endsAtMs, now) + MORE_REST_MS, now + MAX_REST_SECONDS * 1000) } : r));
    cues.speak([rest?.endsAtMs === null ? 'Take the time you need.' : 'Okay, rest a little longer.']);
  };
  const readInstructions = () =>
    cues.speak([...buildSpokenSegments(exercise), ...(exercise.prescribedInstructions ? [`From your therapist: ${exercise.prescribedInstructions}`] : [])]);
  useVoiceCommands([
    { id: 'skip-rest', run: () => endRest(), enabled: !busy && resting },
    { id: 'more-rest', run: restLonger, enabled: !busy && resting },
    { id: 'play-audio', run: readInstructions, enabled: !busy && verify === null },
    { id: 'watch-demo', run: () => { cues.stop(); setWatching(true); }, enabled: !busy && verify === null && !watching },
    { id: 'leave-exercise', run: () => onPlan?.(), enabled: !busy && verify === null && !watching && onPlan !== undefined, confirm: 'go back to the plan' },
    { id: 'ready', run: () => endRest(), enabled: !busy && resting && rest?.endsAtMs === null },
    { id: 'add-one', run: () => handleEvent({ type: 'repetition' }), enabled: live && !reached },
    { id: 'remove-one', run: () => handleEvent({ type: 'repetition_undo' }), enabled: live && progress.repetitionsInSet > 0 },
    { id: 'complete-set', run: completeSet, enabled: live },
    { id: 'complete-exercise', run: () => onComplete(completionValues(progress), countSource), enabled: !busy && done },
    { id: 'skip-exercise', run: onSkip, enabled: !busy, confirm: 'skip this exercise' },
    { id: 'end-session', run: onEnd, enabled: !busy, confirm: 'end the session' },
  ]);
  const lastScored = [...scores].reverse().find((item) => item.result.scored)?.result;
  useAssistantContext({
    screen: verify ? 'checking the set' : resting ? 'rest between sets' : done ? 'exercise finished' : 'exercise in progress',
    exercise: exerciseTitle(exercise),
    set: displaySet,
    sets: progress.prescribedSets,
    reps: progress.repetitionsInSet,
    target: progress.prescribedRepetitions,
    lastScore: lastScored?.scored ? lastScored.ts : null,
    lowConfidence: lastScored?.scored ? lastScored.lowConfidence : false,
    restEndsAtMs: rest ? rest.endsAtMs : undefined,
    counting: camera.enabled ? camera.source === 'camera' : null,
    seen: seenBy(vis.visibility),
    onPause: () => {
      setHeld(true);
      if (resting) setRest({ endsAtMs: null });
    },
    onResume: () => {
      setHeld(false);
      restartClock();
    },
  });
  const countSource: ProgressSource = usedCamera ? (corrected ? 'camera-corrected' : 'camera') : 'manual-development';

  const endRest = useCallback(() => {
    setRest(null);
    trackerRef.current = startBouts(progressRef.current.currentSet, Date.now());
    stallRef.current.lastCheckMs = null;
    cues.speak([...REST_END_CUES]);
  }, [cues]);

  const liveRef = useRef({ counting: false, cameraCounting: false, motion: null as number | null });
  useEffect(() => {
    liveRef.current = {
      counting: !done && !reached && !resting && !idle,
      cameraCounting: camera.enabled && camera.source === 'camera',
      motion: camera.motion,
    };
  });
  useEffect(() => {
    if (!boutsOn) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      if (holdExpired(heldRef.current, now)) cues.speak(releaseWarning());
      setBoutNotice((n) => (n && now - n.sinceMs >= boutConfig.noticeMs ? null : n));
      const stall = stallRef.current;
      const live = liveRef.current;
      const due = stallCheckDue({
        nowMs: now,
        lastProgressMs: trackerRef.current.lastProgressMs,
        lastCheckMs: stall.lastCheckMs,
        counting: live.counting,
        cameraCounting: live.cameraCounting,
        motion: live.motion,
        minMotion: boutConfig.minMotion,
        inFlight: stall.inFlight,
      });
      if (!due) return;
      stall.inFlight = true;
      stall.lastCheckMs = now;
      const spanStartMs = trackerRef.current.startMs;
      void checkExercise(boutConfig.feedUrl, exercise, now - STALL_MS, now)
        .then((check) => {
          if (!mountedRef.current) return;
          setLastStall(check);
          if (check.result === 'different_exercise') holdWarning(spanStartMs);
        })
        .finally(() => {
          stall.inFlight = false;
        });
    }, 500);
    return () => window.clearInterval(timer);
  }, [boutsOn, boutConfig, cues, exercise, holdWarning, releaseWarning]);

  useEffect(() => {
    if (!rest || rest.endsAtMs === null) return;
    const endsAtMs = rest.endsAtMs;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= endsAtMs) endRest();
    }, 250);
    return () => window.clearInterval(timer);
  }, [rest, endRest]);

  const restLeft = rest && rest.endsAtMs !== null ? secondsLeft(rest.endsAtMs, nowMs) : 0;
  const getReady = rest !== null && rest.endsAtMs === null;
  const liveSource: ProgressSource = camera.source === 'camera' ? (corrected ? 'camera-corrected' : 'camera') : countSource;
  const repetitionsShown = done ? progress.prescribedRepetitions : progress.repetitionsInSet;
  const restUnit = restLeft >= 60 ? 'left' : restLeft === 1 ? 'second left' : 'seconds left';

  return (
    <main className="screen exec">
      <MonitorNotice text={monitor.notice ?? boutNotice?.text ?? null} />
      {import.meta.env.DEV && monitor.simulation ? (
        <MonitorDevPanel simulation={monitor.simulation} status={monitor.status} />
      ) : null}
      {import.meta.env.VITE_MIRA_MONITOR_DEBUG === 'true' && (monitor.debug || camera.debug || lastBout || lastStall) ? (
        <MonitorDebugOverlay
          debug={monitor.debug}
          reps={camera.debug}
          cameraSource={camera.source}
          bout={lastBout}
          stall={lastStall}
        />
      ) : null}
      <header className="exec-head">
        <h1 className="far-name">{exerciseTitle(exercise)}</h1>
        <p className="far-position">
          {index} of {total}
        </p>
      </header>
      <div className="card exec-media">
        {resting && vis.visibility ? (
          <VisibilityPanel visibility={vis.visibility} hint={vis.hint} ready={vis.ready} size="large" />
        ) : (
          <>
            <ExerciseImage code={exercise.code} className="exec-image" />
            {vis.visibility ? (
              <VisibilityPanel visibility={vis.visibility} hint={vis.hint} ready={vis.ready} size="small" />
            ) : null}
          </>
        )}
      </div>
      <section className="card exec-progress" aria-labelledby="exec-progress-title">
        <div className="exec-progress-head">
          <h2 id="exec-progress-title" className="exec-set">
          {done
            ? 'All sets complete'
            : rest
              ? `Next: set ${displaySet} of ${progress.prescribedSets}`
              : `Set ${displaySet} of ${progress.prescribedSets}`}
          </h2>
          {rest ? null : <SourceTag source={liveSource} />}
        </div>
        {getReady ? (
          <div className="exec-current exec-rest" aria-live="polite">
            <span className="exec-rest-label">Get ready</span>
            <button className="btn btn-primary btn-lg exec-rest-skip" onClick={endRest} disabled={busy}>
              Start <Icon name="arrowRight" />
            </button>
          </div>
        ) : rest ? (
          <div className="exec-current exec-rest" role="timer" aria-live="polite" aria-label={`Rest: ${formatRest(restLeft)} ${restUnit}`}>
            <span className="exec-rest-label">Rest</span>
            <span className="counter-big">{formatRest(restLeft)}</span>
            <button className="btn btn-primary btn-lg exec-rest-skip" onClick={endRest} disabled={busy}>
              Skip rest <Icon name="arrowRight" />
            </button>
          </div>
        ) : (
          <div className="exec-current" aria-live="polite" aria-label={`${repetitionsShown} of ${progress.prescribedRepetitions} repetitions`}>
            <span className="counter-big">
              {repetitionsShown}
              <span className="counter-of"> / {progress.prescribedRepetitions}</span>
            </span>
          </div>
        )}
        {camera.enabled && camera.source === 'manual' && !done && !rest ? (
          <p className="camera-fallback" role="status">
            Not counting: step into view
          </p>
        ) : null}
        {boutsOn ? <AiScoreCard items={scores} variant="live" /> : <MovementQualityCard variant="live" />}
        {rest ? null : (
          <DevProgressControls
            progress={progress}
            dispatch={handleEvent}
            onSetDone={completeSet}
            busy={busy}
            onCompleteExercise={() => onComplete(completionValues(progress), countSource)}
            mode={camera.source === 'camera' ? 'camera' : 'manual'}
            showUndo={camera.enabled}
          />
        )}
      </section>
      {watching ? (
        <DemoPanel
          code={exercise.code}
          name={exerciseTitle(exercise)}
          onClose={() => {
            setWatching(false);
            restartClock();
          }}
        />
      ) : null}
      {verify?.stage === 'checking' ? <CheckingPanel /> : null}
      {verify?.stage === 'decision' && verify.demo ? (
        <DemoPanel code={exercise.code} name={exerciseTitle(exercise)} onClose={() => setDemo(false)} />
      ) : null}
      {verify?.stage === 'decision' && !verify.demo ? (
        <DecisionPanel
          verification={verify.verification}
          expectedName={exerciseTitle(exercise)}
          predictedName={names(verify.verification).predicted}
          canRepeat={verify.attempt.attemptNumber <= boutConfig.verifyExtraAttempts}
          onRepeat={repeatSet}
          onWatchDemo={() => setDemo(true)}
          onContinue={continueUnverified}
        />
      ) : null}
      <footer className="action-bar">
        {error ? (
          <p className="message message-error action-bar-error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn btn-outline btn-lg action-secondary" onClick={onSkip} disabled={busy}>
          <Icon name="skip" /> Skip
        </button>
        <button className="btn btn-outline btn-lg action-secondary" onClick={onEnd} disabled={busy}>
          <Icon name="xCircle" /> End Session
        </button>
      </footer>
    </main>
  );
}
