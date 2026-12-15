import { useEffect, useState } from 'react';

import { exerciseTitle } from '../lib/format';
import type { KioskSessionExercise } from '../types';
import { ExerciseImage } from './ExerciseImage';
import { useVoiceCommands } from '../voice/registry';
import { Icon } from './Icon';

const STEPS = ['3', '2', '1', 'Begin'];
const STEP_MS = 1000;

interface Props {
  exercise: KioskSessionExercise;
  index: number;
  total: number;
  onDone: () => void;
  onCancel: () => void;
}

export function Countdown({ exercise, index, total, onDone, onCancel }: Props) {
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  useVoiceCommands([{ id: 'cancel-countdown', run: onCancel, enabled: !last }]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (step < STEPS.length - 1) setStep(step + 1);
      else onDone();
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [step, onDone]);

  return (
    <main className="screen countdown-screen">
      <header className="cd-head">
        <h1 className="far-name">{exerciseTitle(exercise)}</h1>
        <p className="far-position">
          {index} of {total}
        </p>
      </header>
      <ExerciseImage code={exercise.code} className="cd-image" />
      <div className={`ring ${last ? 'ring-go' : ''}`}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle className="ring-track" cx="50" cy="50" r="44" />
          <circle key={step} className="ring-progress" cx="50" cy="50" r="44" pathLength={100} />
        </svg>
        <span className="ring-value" aria-live="assertive">
          {STEPS[step]}
        </span>
      </div>
      <button className="btn btn-outline btn-lg cd-cancel" onClick={onCancel} disabled={last}>
        <Icon name="xCircle" /> Cancel
      </button>
    </main>
  );
}
