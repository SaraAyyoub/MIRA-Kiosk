import { useEffect, useState } from 'react';

import { stepDurationMs } from '../lib/stepShow';

export function StepShow({ steps }: { steps: string[] }) {
  const [index, setIndex] = useState(0);
  const shown = index % Math.max(steps.length, 1);
  const text = steps[shown] ?? '';

  useEffect(() => {
    if (steps.length < 2) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % steps.length), stepDurationMs(text));
    return () => window.clearTimeout(timer);
  }, [index, steps.length, text]);

  if (steps.length === 0) return null;
  return (
    <button
      type="button"
      className="step-show"
      onClick={() => setIndex((i) => (i + 1) % steps.length)}
      aria-label={`Step ${shown + 1} of ${steps.length}: ${text}`}
    >
      <span className="step-show-text">{text}</span>
      {steps.length > 1 ? (
        <span className="step-show-dots" aria-hidden>
          {steps.map((_, i) => (
            <span key={i} className={i === shown ? 'step-show-dot step-show-dot-on' : 'step-show-dot'} />
          ))}
        </span>
      ) : null}
    </button>
  );
}
