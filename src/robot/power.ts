import { isLoopbackUrl } from '../network/agentSelection.ts';

export const DEFAULT_POWER_URL = 'http://127.0.0.1:8772';
export const POWER_POLL_MS = 5_000;
const TIMEOUT_MS = 4000;

export interface PowerConfig {
  enabled: boolean;
  url: string;
}

export interface UpsStatus {
  name: string;
  label: string;
  ok: boolean;
  error: string | null;
  voltageV: number | null;
  powerW: number | null;
  socPercent: number | null;
  runtimeMin: number | null;
  charging: boolean;
}

export interface PowerStatus {
  ups: UpsStatus[];
  estimate: boolean;
}

export interface UpsEnergy {
  energyWh: number;
  socStart: number | null;
  socEnd: number | null;
}

export interface SessionEnergy {
  sessionId: string;
  running: boolean;
  durationS: number;
  totalWh: number;
  ups: Record<string, UpsEnergy>;
  estimate: boolean;
}

export function readPowerConfig(env: { enabled?: string; url?: string }): PowerConfig {
  return {
    enabled: env.enabled === 'true',
    url: env.url && isLoopbackUrl(env.url) ? env.url.replace(/\/+$/, '') : DEFAULT_POWER_URL,
  };
}

const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
const text = (v: unknown, max = 80): string | null => (typeof v === 'string' ? v.slice(0, max) : null);
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function parsePower(value: unknown): PowerStatus | null {
  if (!isRecord(value) || !Array.isArray(value.ups)) return null;
  const ups: UpsStatus[] = [];
  for (const item of value.ups) {
    if (!isRecord(item)) continue;
    const name = text(item.name, 20);
    if (!name) continue;
    ups.push({
      name,
      label: text(item.label, 30) ?? name,
      ok: item.ok === true,
      error: text(item.error, 120),
      voltageV: num(item.voltageV, 0, 40),
      powerW: num(item.powerW, -500, 500),
      socPercent: num(item.socPercent, 0, 100),
      runtimeMin: num(item.runtimeMin, 0, 100_000),
      charging: item.charging === true,
    });
  }
  return { ups, estimate: value.estimate !== false };
}

export function parseEnergy(value: unknown): SessionEnergy | null {
  if (!isRecord(value) || typeof value.sessionId !== 'string' || !isRecord(value.ups)) return null;
  const durationS = num(value.durationS, 0, 86_400);
  const totalWh = num(value.totalWh, 0, 20_000);
  if (durationS === null || totalWh === null) return null;
  const ups: Record<string, UpsEnergy> = {};
  for (const [name, part] of Object.entries(value.ups)) {
    if (!isRecord(part)) continue;
    const energyWh = num(part.energyWh, 0, 10_000);
    if (energyWh === null) continue;
    ups[name] = { energyWh, socStart: num(part.socStart, 0, 100), socEnd: num(part.socEnd, 0, 100) };
  }
  return { sessionId: value.sessionId, running: value.running === true, durationS, totalWh, ups, estimate: value.estimate !== false };
}

async function call(baseUrl: string, method: 'GET' | 'POST', path: string, body: unknown, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method,
      headers: body === undefined ? { 'X-MIRA-Agent': '1' } : { 'X-MIRA-Agent': '1', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const defaultFetch: typeof fetch = (...args) => fetch(...args);

export const fetchPower = async (url: string, fetchImpl = defaultFetch) => parsePower(await call(url, 'GET', '/v1/power', undefined, fetchImpl));

export const startEnergy = async (url: string, sessionId: string, fetchImpl = defaultFetch) =>
  parseEnergy(await call(url, 'POST', '/v1/session/start', { sessionId }, fetchImpl));

export const endEnergy = async (url: string, sessionId: string, fetchImpl = defaultFetch) =>
  parseEnergy(await call(url, 'POST', '/v1/session/end', { sessionId }, fetchImpl));

export function formatRuntime(minutes: number | null): string | null {
  if (minutes === null) return null;
  const m = Math.round(minutes);
  if (m < 60) return `about ${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? `about ${h} h` : `about ${h} h ${rest} min`;
}

export function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export function energyBody(sessionId: string, energy: SessionEnergy): Record<string, unknown> {
  const part = (name: string) => energy.ups[name] ?? null;
  const motors = part('motors');
  const jetson = part('jetson');
  return {
    action: 'record_session_energy',
    session_id: sessionId,
    duration_s: Math.round(energy.durationS),
    motors_wh: motors?.energyWh ?? null,
    jetson_wh: jetson?.energyWh ?? null,
    motors_battery_start: motors?.socStart ?? null,
    motors_battery_end: motors?.socEnd ?? null,
    jetson_battery_start: jetson?.socStart ?? null,
    jetson_battery_end: jetson?.socEnd ?? null,
    estimate: energy.estimate,
  };
}
