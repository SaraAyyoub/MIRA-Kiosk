import type { BoutResult } from './boutAnalysis.ts';

export const SAVE_TIMEOUT_MS = 10_000;
export const SAVE_RETRY_DELAYS_MS: readonly number[] = [2_000, 6_000];

export function boutScoreBody(
  sessionId: string,
  sequenceNumber: number,
  setNumber: number,
  boutNumber: number,
  result: BoutResult,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    action: 'record_bout_score',
    session_id: sessionId,
    sequence_number: sequenceNumber,
    set_number: setNumber,
    bout_number: boutNumber,
    scored: result.scored,
  };
  if (result.scored) {
    body.model = result.model;
    if (result.model === 'kimore') Object.assign(body, { po: result.po, cf: result.cf });
    else {
      body.ts = result.ts;
      if (result.po !== null) body.po = result.po;
      if (result.cf !== null) body.cf = result.cf;
    }
    Object.assign(body, { low_confidence: result.lowConfidence, model_sha256: result.modelSha256 });
    if (result.check.result === 'different_exercise' && result.scoredExercise) body.detected_exercise = result.scoredExercise;
  } else {
    body.reason = result.reason;
    if (result.reason === 'different_exercise') body.detected_exercise = result.check.detected;
  }
  return body;
}

export function withoutParts(body: Record<string, unknown>): Record<string, unknown> | null {
  if (body.model !== 'mira15' || (body.po === undefined && body.cf === undefined)) return null;
  const { po: _po, cf: _cf, ...total } = body;
  return total;
}

export type SaveAttempt =
  | { ok: true; already: boolean }
  | { ok: false; status: number | null; code: string | null; network: boolean };

export type BoutSaveOutcome =
  | { saved: true; already: boolean; attempts: number }
  | { saved: false; reason: string; attempts: number };

export function retryable(attempt: SaveAttempt): boolean {
  return !attempt.ok && (attempt.network || attempt.status === null || attempt.status >= 500);
}

export function failureReason(attempt: Extract<SaveAttempt, { ok: false }>): string {
  if (attempt.code) return attempt.code;
  if (attempt.network) return 'offline';
  return attempt.status !== null ? `http ${attempt.status}` : 'unknown';
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function saveWithRetries(
  send: () => Promise<SaveAttempt>,
  wait: (ms: number) => Promise<void> = pause,
  delays: readonly number[] = SAVE_RETRY_DELAYS_MS,
): Promise<BoutSaveOutcome> {
  for (let attempt = 1; ; attempt++) {
    let result: SaveAttempt;
    try {
      result = await send();
    } catch {
      result = { ok: false, status: null, code: null, network: true };
    }
    if (result.ok) return { saved: true, already: result.already, attempts: attempt };
    const delay = delays[attempt - 1];
    if (!retryable(result) || delay === undefined) {
      return { saved: false, reason: failureReason(result), attempts: attempt };
    }
    await wait(delay);
  }
}

export function saveStatusText(status: BoutSaveOutcome | 'saving' | null): string | null {
  if (status === null) return null;
  if (status === 'saving') return 'Saving score…';
  if (status.saved) return status.already ? 'Score already saved' : 'Score saved';
  return `Score not saved: ${status.reason}${status.attempts > 1 ? ` (${status.attempts} tries)` : ''}`;
}
