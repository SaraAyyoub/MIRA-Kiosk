import { useEffect, useState } from 'react';

import { buildSessionSummary, prescribedTotalRepetitions, type RecordedResult } from '../execution/exerciseResults';
import { exerciseTitle } from '../lib/format';
import type { KioskSessionExercise } from '../types';
import { useAssistantContext, useVoiceCommands } from '../voice/registry';
import { finishSessionEnergy } from '../robot/energyFlow';
import type { SessionEnergy } from '../robot/power';
import { Icon } from './Icon';
import { SessionEnergyCard } from './PowerStatus';

interface Props {
  sessionId: string;
  exercises: KioskSessionExercise[];
  results: Readonly<Record<number, RecordedResult>>;
  completed: number;
  skipped: number;
  total: number;
  onFinish: () => void;
}

export function SessionSummary({ sessionId, exercises, results, completed, skipped, total, onFinish }: Props) {
  useVoiceCommands([{ id: 'finish', run: onFinish }]);
  const [energy, setEnergy] = useState<SessionEnergy | null>(null);
  useEffect(() => {
    let active = true;
    void finishSessionEnergy(sessionId).then((value) => {
      if (active) setEnergy(value);
    });
    return () => {
      active = false;
    };
  }, [sessionId]);
  useAssistantContext({ screen: 'session summary' });
  const rows = buildSessionSummary(exercises, results);
  return (
    <main className="screen summary-screen">
      <header className="summary-head">
        <span className="complete-check">
          <Icon name="check" />
        </span>
        <div>
          <h1 className="display">Great work!</h1>
          <p className="lead">
            {completed} of {total} exercises done{skipped > 0 ? ` · ${skipped} skipped` : ''}
          </p>
        </div>
      </header>

      <section className="card summary-card" aria-label="Exercise summary">
        <ol className="summary-list">
          {rows.map((row) => (
            <li key={row.exercise.sequenceNumber} className={`summary-row summary-${row.kind}`}>
              <span className="summary-name">
                {exerciseTitle(row.exercise)}
              </span>
              {row.kind === 'completed' ? (
                <span className="summary-figures">
                  {row.result.repetitionsCompleted} of{' '}
                  {prescribedTotalRepetitions(row.result.prescribedSets, row.result.prescribedRepetitions)} reps
                </span>
              ) : row.kind === 'completed-unavailable' ? (
                <span className="summary-figures summary-figures-missing">values not available on this kiosk</span>
              ) : null}
              <span className={`summary-status summary-status-${row.kind.startsWith('completed') ? 'completed' : 'skipped'}`}>
                {row.kind.startsWith('completed') ? 'Done' : row.kind === 'skipped' ? 'Skipped' : 'Not finished'}
              </span>
            </li>
          ))}
        </ol>
      </section>

      <SessionEnergyCard energy={energy} />

      <footer className="action-bar">
        <span />
        <button className="btn btn-primary btn-lg action-primary" onClick={onFinish}>
          Finish <Icon name="arrowRight" />
        </button>
      </footer>
    </main>
  );
}
