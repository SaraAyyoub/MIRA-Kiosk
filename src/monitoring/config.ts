import { isLoopbackUrl } from '../network/agentSelection.ts';

export const DEFAULT_FEED_URL = 'http://127.0.0.1:8766';

export interface MonitorConfig {
  enabled: boolean;
  simulated: boolean;
  repCounting: boolean;
  spokenCount: boolean;
  bouts: boolean;
  debug: boolean;
  jointVisibility: boolean;
  setVerification: boolean;
  verifyAcceptConfidence: number;
  verifyHighConfidence: number;
  verifyMinMargin: number;
  verifyExtraAttempts: number;
  verifyTimeoutMs: number;
  feedUrl: string;
  minConfidence: number;
  mismatchMs: number;
  minMismatchWindows: number;
  cooldownMs: number;
  noticeMs: number;
  minJointFraction: number;
  minMotion: number;
  staleMs: number;
}

export interface MonitorEnv {
  production: boolean;
  enabled?: string;
  simulated?: string;
  repCounting?: string;
  spokenCount?: string;
  bouts?: string;
  debug?: string;
  jointVisibility?: string;
  setVerification?: string;
  verifyAcceptConfidence?: string;
  verifyHighConfidence?: string;
  verifyMinMargin?: string;
  verifyExtraAttempts?: string;
  verifyTimeoutSeconds?: string;
  url?: string;
  minConfidence?: string;
  mismatchSeconds?: string;
  minMismatchWindows?: string;
  cooldownSeconds?: string;
  noticeSeconds?: string;
  minJointFraction?: string;
  minMotion?: string;
  staleSeconds?: string;
}

function num(value: string | undefined, fallback: number, min: number, max: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
}

export function readMonitorConfig(env: MonitorEnv): MonitorConfig {
  return {
    enabled: env.enabled === 'true',
    simulated: !env.production && env.simulated === 'true',
    repCounting: env.repCounting === 'true',
    spokenCount: env.repCounting === 'true' && env.spokenCount === 'true',
    bouts: env.bouts === 'true',
    debug: env.debug === 'true',
    jointVisibility: env.jointVisibility === 'true',
    setVerification: env.bouts === 'true' && env.setVerification === 'true',
    verifyAcceptConfidence: num(env.verifyAcceptConfidence, 0.7, 0.2, 1),
    verifyHighConfidence: num(env.verifyHighConfidence, 0.9, 0.5, 1),
    verifyMinMargin: num(env.verifyMinMargin, 0.15, 0, 1),
    verifyExtraAttempts: Math.round(num(env.verifyExtraAttempts, 1, 0, 3)),
    verifyTimeoutMs: num(env.verifyTimeoutSeconds, 20, 5, 120) * 1000,
    feedUrl: env.url && isLoopbackUrl(env.url) ? env.url.replace(/\/+$/, '') : DEFAULT_FEED_URL,
    minConfidence: num(env.minConfidence, 0.95, 0.2, 1),
    mismatchMs: num(env.mismatchSeconds, 5, 1, 60) * 1000,
    minMismatchWindows: Math.round(num(env.minMismatchWindows, 3, 1, 20)),
    cooldownMs: num(env.cooldownSeconds, 20, 5, 600) * 1000,
    noticeMs: num(env.noticeSeconds, 10, 3, 60) * 1000,
    minJointFraction: num(env.minJointFraction, 0.8, 0.1, 1),
    minMotion: num(env.minMotion, 0.15, 0, 2),
    staleMs: num(env.staleSeconds, 3, 1, 30) * 1000,
  };
}
