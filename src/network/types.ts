export type Security = 'open' | 'wpa2' | 'wpa3' | 'enterprise';

export interface WifiNetwork {
  ssid: string;
  signal: number;
  security: Security;
  inUse: boolean;
  saved: boolean;
  simulated: boolean;
}

export type Connectivity = 'full' | 'limited' | 'none' | 'unknown';

export interface WifiStatus {
  radio: 'on' | 'off';
  state: 'connected' | 'connecting' | 'disconnected' | 'unavailable';
  ssid: string | null;
  signal: number | null;
  security: Security | null;
  connectivity: Connectivity;
  simulated: boolean;
}

export type AttemptState =
  | { state: 'connecting' }
  | { state: 'connected'; connectivity: Connectivity }
  | { state: 'failed'; reason: FailureReason; previousRestored: boolean };

export type FailureReason = 'wrong_password' | 'timeout' | 'no_ip' | 'unsupported' | 'not_found' | 'unknown';

export type AgentErrorCode =
  | 'agent_unavailable'
  | 'not_configured'
  | 'wrong_pin'
  | 'locked_out'
  | 'session_expired'
  | 'busy'
  | 'rate_limited'
  | 'invalid_request';

export class AgentError extends Error {
  readonly code: AgentErrorCode;
  readonly retryAfterSeconds: number | null;
  constructor(code: AgentErrorCode, retryAfterSeconds: number | null = null) {
    super(code);
    this.name = 'AgentError';
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface AdminSession {
  token: string;
  expiresAt: number;
}

export interface NetworkAgent {
  readonly kind: 'http' | 'simulated';
  health(): Promise<{ ok: boolean; pinConfigured: boolean }>;
  unlock(pin: string): Promise<AdminSession>;
  lock(session: AdminSession): Promise<void>;
  status(session: AdminSession): Promise<WifiStatus>;
  scan(session: AdminSession): Promise<void>;
  networks(session: AdminSession): Promise<WifiNetwork[]>;
  connect(session: AdminSession, ssid: string, password: string | null): Promise<{ attemptId: string }>;
  attempt(session: AdminSession, attemptId: string): Promise<AttemptState>;
  disconnect(session: AdminSession): Promise<void>;
  reconnect(session: AdminSession, ssid: string): Promise<{ attemptId: string }>;
}

export const PIN_MIN = 6;
export const PIN_MAX = 8;
export const WPA_MIN = 8;
export const WPA_MAX = 63;

export function isValidPin(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_MIN},${PIN_MAX}}$`).test(pin);
}

export function isValidSsid(ssid: string): boolean {
  const bytes = new TextEncoder().encode(ssid).length;
  return bytes >= 1 && bytes <= 32;
}

export function wifiPasswordProblem(password: string): string | null {
  if (/^[0-9a-fA-F]{64}$/.test(password)) return null;
  if (!/^[\x20-\x7e]*$/.test(password)) return 'Use letters, numbers and symbols only.';
  if (password.length < WPA_MIN) return `At least ${WPA_MIN} characters.`;
  if (password.length > WPA_MAX) return `At most ${WPA_MAX} characters.`;
  return null;
}

export function needsPassword(network: Pick<WifiNetwork, 'security' | 'saved'>): boolean {
  return (network.security === 'wpa2' || network.security === 'wpa3') && !network.saved;
}

export const SECURITY_LABELS: Record<Security, string> = {
  open: 'Open network (not secured)',
  wpa2: 'Secured (WPA2)',
  wpa3: 'Secured (WPA3)',
  enterprise: 'Enterprise (not supported)',
};

export function signalBars(signal: number | null): number {
  if (signal === null) return 0;
  if (signal >= 75) return 4;
  if (signal >= 50) return 3;
  if (signal >= 25) return 2;
  return signal > 0 ? 1 : 0;
}

export const FAILURE_MESSAGES: Record<FailureReason, string> = {
  wrong_password: 'The password was not accepted. Check it and try again.',
  timeout: 'The network did not respond in time.',
  no_ip: 'Connected to the network, but it did not provide an address.',
  unsupported: 'This type of network is not supported.',
  not_found: 'The network is no longer in range.',
  unknown: 'The connection could not be completed.',
};

export const AGENT_ERROR_MESSAGES: Record<AgentErrorCode, string> = {
  agent_unavailable: 'The network service is not available on this device.',
  not_configured: 'The admin PIN has not been set up on this robot.',
  wrong_pin: 'Incorrect PIN.',
  locked_out: 'Too many incorrect attempts. Try again later.',
  session_expired: 'Your admin session has ended. Enter the PIN again.',
  busy: 'Another connection is in progress. Please wait.',
  rate_limited: 'Please wait a moment before trying again.',
  invalid_request: 'That request was not accepted.',
};

export function agentErrorCode(error: unknown): AgentErrorCode {
  return error instanceof AgentError ? error.code : 'agent_unavailable';
}
