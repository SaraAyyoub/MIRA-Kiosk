import { useCallback, useEffect, useRef, useState } from 'react';

import {
  INITIAL_CAMERA_STATE,
  observeReps,
  rebaseline,
  sourceAt,
  type CameraRepsState,
  type CountSource,
} from './cameraReps';
import type { MonitorConfig } from './config';
import { monitorConfig } from './env';
import { createHttpFeed } from './feed';
import { EXERCISE_CODES, type ExerciseCode, type RepLimit, type RepPhase } from './types';

const POLL_MS = 300;

export interface CameraRepsDebug {
  code: ExerciseCode;
  signal: number | null;
  phase: RepPhase | null;
  limit: RepLimit | null;
  counter: number | null;
  thisSet: number | null;
  motion: number | null;
}

export interface CameraReps {
  enabled: boolean;
  spokenCount: boolean;
  source: CountSource | 'off';
  rebaseline: () => void;
  motion: number | null;
  debug: CameraRepsDebug | null;
}

const isExerciseCode = (code: string): code is ExerciseCode => (EXERCISE_CODES as readonly string[]).includes(code);

export function useCameraReps(
  exercise: { code: string },
  counting: boolean,
  onRepetitions: (n: number) => void,
  configOverride?: MonitorConfig,
): CameraReps {
  const { code } = exercise;
  const [config] = useState(() => configOverride ?? monitorConfig());
  const enabled = config.repCounting && isExerciseCode(code);
  const [feed] = useState(() => (enabled ? createHttpFeed(config.feedUrl) : null));
  const stateRef = useRef<CameraRepsState>(INITIAL_CAMERA_STATE);
  const countingRef = useRef(counting);
  const callbackRef = useRef(onRepetitions);
  const [view, setView] = useState<{ source: CountSource; debug: CameraRepsDebug | null; motion: number | null }>({
    source: 'manual',
    debug: null,
    motion: null,
  });

  useEffect(() => {
    countingRef.current = counting;
    callbackRef.current = onRepetitions;
  });

  useEffect(() => {
    if (!enabled || !feed || !isExerciseCode(code)) return;
    let inFlight = false;
    const timer = window.setInterval(() => {
      if (inFlight) return;
      inFlight = true;
      feed
        .latest()
        .then((prediction) => {
          const now = Date.now();
          const reps = prediction?.reps ?? null;
          const result = observeReps(stateRef.current, reps, code, now);
          stateRef.current = result.state;
          if (result.newReps > 0 && countingRef.current) callbackRef.current(result.newReps);
          const s = result.state;
          setView({
            source: sourceAt(s, now),
            motion: prediction && prediction.visible && prediction.persons === 1 ? prediction.motion : null,
            debug: {
              code,
              signal: reps ? reps.signals[code] : null,
              phase: s.phase,
              limit: reps ? reps.limits[code] : null,
              counter: s.lastCount,
              thisSet: s.lastCount !== null && s.setStartCount !== null ? s.lastCount - s.setStartCount : null,
              motion: prediction ? prediction.motion : null,
            },
          });
        })
        .catch(() => {
          setView((v) => ({ ...v, source: sourceAt(stateRef.current, Date.now()), motion: null }));
        })
        .finally(() => {
          inFlight = false;
        });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [enabled, feed, code]);

  const rebase = useCallback(() => {
    stateRef.current = rebaseline(stateRef.current);
  }, []);

  if (!enabled) return { enabled: false, spokenCount: false, source: 'off', rebaseline: rebase, motion: null, debug: null };
  return {
    enabled: true,
    spokenCount: config.spokenCount,
    source: view.source,
    rebaseline: rebase,
    motion: view.source === 'camera' ? view.motion : null,
    debug: view.debug,
  };
}
