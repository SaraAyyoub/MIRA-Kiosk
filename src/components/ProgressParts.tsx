import { CURRENT_PROGRESS_SOURCE, PROGRESS_SOURCE_LABELS, type ProgressSource } from '../execution/exerciseProgress';
import { summarizeScores, type ScoredBout } from '../execution/aiScores';
import { MOVEMENT_QUALITY } from '../execution/exerciseResults';
import { Icon } from './Icon';

export function SourceTag({ source = CURRENT_PROGRESS_SOURCE }: { source?: ProgressSource }) {
  return (
    <span className="source-tag">
      <Icon name="clipboard" /> {PROGRESS_SOURCE_LABELS[source]}
    </span>
  );
}

export function Tally({ label, done, target }: { label: string; done: number; target: number }) {
  return (
    <div className="tally">
      <span className="tally-label">{label}</span>
      <span className="tally-value">
        {done} <span className="tally-of">of {target}</span>
      </span>
    </div>
  );
}

export function MovementQualityCard({ variant }: { variant: 'live' | 'result' }) {
  const live = variant === 'live';
  return (
    <section className="card quality-card" aria-labelledby={`quality-${variant}`}>
      <h2 id={`quality-${variant}`} className="quality-title">
        <span className="icon-circle icon-circle-sm quality-icon">
          <Icon name="help" />
        </span>
        {live ? 'Movement tracking' : 'Movement quality'}
        <span className="quality-status">{live ? 'Not connected' : MOVEMENT_QUALITY.label}</span>
      </h2>
      <p className="quality-text">
        {live
          ? 'Automatic repetition counting, posture feedback and movement scoring are not available yet.'
          : MOVEMENT_QUALITY.explanation}
      </p>
    </section>
  );
}

export function AiScoreCard({ items, variant, pending = 0 }: { items: readonly ScoredBout[]; variant: 'live' | 'result'; pending?: number }) {
  const summary = summarizeScores(items);
  const live = variant === 'live';
  return (
    <section className="card quality-card ai-score" aria-labelledby={`ai-score-${variant}`}>
      <h2 id={`ai-score-${variant}`} className="quality-title">
        <span className="icon-circle icon-circle-sm quality-icon">
          <Icon name="heartPulse" />
        </span>
        Score
        <span className="quality-status">{pending > 0 && !live ? 'Scoring…' : summary.scored > 0 ? `${summary.scored} scored` : live ? 'Listening' : 'No score'}</span>
      </h2>
      {summary.average === null ? (
        <p className="quality-text">
          {live
            ? 'Your score appears after the set'
            : pending > 0
              ? 'Working out your score…'
              : items.length > 0
              ? 'These repetitions could not be scored.'
              : 'No AI score for this exercise yet.'}
        </p>
      ) : (
        <>
          <div className="ai-score-main">
            <span className="ai-score-value">{summary.average.toFixed(1)}</span>
            <span className="ai-score-of">/ 50{summary.spread === null ? '' : ` ± ${summary.spread.toFixed(1)}`}</span>
            {summary.lowConfidence ? <span className="ai-score-low">low confidence</span> : null}
          </div>
          <div className="ai-score-parts">
            <span>PO: {summary.po === null ? '—' : `${summary.po.toFixed(1)} / 15`}</span>
            <span>CF: {summary.cf === null ? '—' : `${summary.cf.toFixed(1)} / 35`}</span>
          </div>
        </>
      )}
      {summary.rows.length > 0 ? (
        <ul className="ai-score-list">
          {summary.rows.map((row) => (
            <li key={row.label} className={row.low ? 'ai-score-low' : undefined}>
              {row.label}: {row.text}
              <span className="ai-score-har">{row.recognised}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {summary.average !== null ? <p className="ai-score-note">AI estimate for your therapist, not a diagnosis.</p> : null}
    </section>
  );
}
