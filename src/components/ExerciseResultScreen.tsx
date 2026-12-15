import type { ScoredBout } from '../execution/aiScores';
import type { RecordedResult } from '../execution/exerciseResults';
import { prescribedTotalRepetitions } from '../execution/exerciseResults';
import { exerciseTitle } from '../lib/format';
import type { KioskSessionExercise } from '../types';
import { useAssistantContext, useVoiceCommands } from '../voice/registry';
import { Icon } from './Icon';
import { AiScoreCard, MovementQualityCard, SourceTag, Tally } from './ProgressParts';

interface Props {
  exercise: KioskSessionExercise;
  index: number;
  total: number;
  result: RecordedResult | null;
  isLast: boolean;
  scores?: readonly ScoredBout[];
  pending?: number;
  busy: boolean;
  error: string | null;
  onContinue: () => void;
}

export function ExerciseResultScreen({ exercise, index, total, result, isLast, scores, pending = 0, busy, error, onContinue }: Props) {
  useVoiceCommands([{ id: 'next', run: onContinue, enabled: !busy }]);
  useAssistantContext({ screen: 'exercise result' });
  return (
    <main className="screen results">
      <header className="results-head">
        <span className="complete-check">
          <Icon name="check" />
        </span>
        <h1 className="far-name">{exerciseTitle(exercise)} done</h1>
        <p className="far-position">
          {index} of {total}
        </p>
      </header>

      <section className="card results-card" aria-label="Completed">
        {result ? (
          <>
            <div className="tallies tallies-lg">
              <Tally label="Sets" done={result.setsCompleted} target={result.prescribedSets} />
              <Tally
                label="Reps"
                done={result.repetitionsCompleted}
                target={prescribedTotalRepetitions(result.prescribedSets, result.prescribedRepetitions)}
              />
            </div>
            <SourceTag source={result.source} />
          </>
        ) : (
          <p className="results-note">This exercise is recorded as completed.</p>
        )}
      </section>

      {scores ? <AiScoreCard items={scores} variant="result" pending={pending} /> : <MovementQualityCard variant="result" />}

      <footer className="action-bar">
        {error ? (
          <p className="message message-error action-bar-error" role="alert">
            {error}
          </p>
        ) : null}
        <span />
        <button className="btn btn-primary btn-lg action-primary" onClick={onContinue} disabled={busy}>
          {busy ? 'Saving…' : isLast ? 'Finish Session' : 'Next Exercise'} <Icon name="arrowRight" />
        </button>
      </footer>
    </main>
  );
}
