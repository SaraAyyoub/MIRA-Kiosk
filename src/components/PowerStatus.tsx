import { useEffect, useState } from 'react';

import { powerConfig } from '../robot/energyFlow';
import { fetchPower, formatDuration, formatRuntime, POWER_POLL_MS, type PowerStatus as Status, type SessionEnergy } from '../robot/power';

function usePower(): Status | null {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (!powerConfig.enabled) return;
    let active = true;
    let timer: number | undefined;
    const poll = async () => {
      const next = await fetchPower(powerConfig.url);
      if (!active) return;
      setStatus(next);
      timer = window.setTimeout(() => void poll(), POWER_POLL_MS);
    };
    void poll();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);
  return status;
}

export function PowerStatusBar() {
  const status = usePower();
  if (!powerConfig.enabled || status === null || status.ups.length === 0) return null;
  return (
    <div className="power-bar" role="status" aria-label="Battery status">
      {status.ups.map((ups) => {
        const level = ups.socPercent === null ? '--' : `${Math.round(ups.socPercent)}%`;
        const runtime = ups.charging ? 'charging' : formatRuntime(ups.runtimeMin);
        const tone = !ups.ok ? 'power-error' : ups.socPercent !== null && ups.socPercent < 20 ? 'power-low' : '';
        return (
          <span key={ups.name} className={`power-chip ${tone}`} title={ups.error ?? undefined}>
            <span className="power-label">{ups.label}</span>
            <span className="power-level">{ups.ok ? level : 'no reading'}</span>
            {ups.ok && ups.voltageV !== null ? <span className="power-voltage">{ups.voltageV.toFixed(1)} V</span> : null}
            {ups.ok && runtime ? <span className="power-runtime">{runtime}</span> : null}
          </span>
        );
      })}
    </div>
  );
}

const LABELS: Record<string, string> = { motors: 'Motors', jetson: 'Computer' };

export function SessionEnergyCard({ energy }: { energy: SessionEnergy | null }) {
  if (!powerConfig.enabled || energy === null) return null;
  return (
    <section className="card energy-card" aria-label="Energy used this session">
      <h2 className="energy-title">Energy used this session</h2>
      <p className="energy-total">
        {energy.totalWh.toFixed(1)} Wh in {formatDuration(energy.durationS)}
        {energy.estimate ? <span className="energy-note"> (estimate)</span> : null}
      </p>
      <ul className="energy-list">
        {Object.entries(energy.ups).map(([name, part]) => (
          <li key={name}>
            <span className="energy-name">{LABELS[name] ?? name}</span>
            <span>{part.energyWh.toFixed(1)} Wh</span>
            {part.socStart !== null && part.socEnd !== null ? (
              <span className="energy-battery">
                battery {Math.round(part.socStart)}% → {Math.round(part.socEnd)}%
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
