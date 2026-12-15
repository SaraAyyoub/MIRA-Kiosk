import type { StartChoice } from './mission.ts';

export const START_EVENT = 'choice';
export const TAKEN_EVENT = 'taken';
export const startChannelName = (sessionId: string) => `mira-start-${sessionId}`;

export interface StartMessage {
  choice: StartChoice;
  id: string;
}

export function parseStartMessage(value: unknown): StartMessage | null {
  if (typeof value !== 'object' || value === null) return null;
  const { choice, id } = value as Record<string, unknown>;
  if (choice !== 'come' && choice !== 'stay') return null;
  if (typeof id !== 'string' || !/^[a-z0-9]{1,32}$/.test(id)) return null;
  return { choice, id };
}
