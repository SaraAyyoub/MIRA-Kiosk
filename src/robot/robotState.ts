export type RobotSession = 'none' | 'available' | 'completed_today' | 'active';

export interface RobotState {
  linked: boolean;
  deviceName: string | null;
  session: RobotSession;
}

const SESSIONS: readonly RobotSession[] = ['none', 'available', 'completed_today', 'active'];

export function parseRobotState(value: unknown): RobotState | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid robot state');
  const record = value as Record<string, unknown>;
  if (typeof record.linked !== 'boolean') throw new Error('Invalid robot state');
  const session = record.session;
  if (typeof session !== 'string' || !(SESSIONS as readonly string[]).includes(session)) {
    throw new Error('Invalid robot state');
  }
  return {
    linked: record.linked,
    deviceName: typeof record.device_name === 'string' ? record.device_name : null,
    session: session as RobotSession,
  };
}

export const POLL_UNLINKED_MS = 3_000;
export const POLL_LINKED_MS = 5_000;

const RENEW_BEFORE_EXPIRY_S = 5;
const SERVER_MIN_INTERVAL_S = 20;

export function qrRenewDelayMs(expiresInSeconds: number): number {
  return Math.max(SERVER_MIN_INTERVAL_S, expiresInSeconds - RENEW_BEFORE_EXPIRY_S) * 1000;
}

export function secondsLeft(expiresAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 1000));
}
