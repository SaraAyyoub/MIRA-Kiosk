import { recordSessionEnergy } from '../services/kiosk';
import { endEnergy, energyBody, readPowerConfig, startEnergy, type SessionEnergy } from './power';

export const powerConfig = readPowerConfig({
  enabled: import.meta.env.VITE_MIRA_POWER_ENABLED as string | undefined,
  url: import.meta.env.VITE_MIRA_POWER_URL as string | undefined,
});

const started = new Set<string>();
const finished = new Map<string, Promise<SessionEnergy | null>>();

export function startSessionEnergy(sessionId: string): void {
  if (!powerConfig.enabled || started.has(sessionId)) return;
  started.add(sessionId);
  void startEnergy(powerConfig.url, sessionId);
}

export function finishSessionEnergy(sessionId: string): Promise<SessionEnergy | null> {
  if (!powerConfig.enabled) return Promise.resolve(null);
  const known = finished.get(sessionId);
  if (known) return known;
  const pending = endEnergy(powerConfig.url, sessionId).then(async (energy) => {
    if (energy) {
      const outcome = await recordSessionEnergy(energyBody(sessionId, energy));
      if (!outcome.saved) console.warn(`session energy not saved: ${outcome.reason}`);
    } else {
      finished.delete(sessionId);
    }
    return energy;
  });
  finished.set(sessionId, pending);
  return pending;
}
