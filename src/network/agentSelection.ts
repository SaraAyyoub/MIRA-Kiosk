export const DEFAULT_AGENT_URL = 'http://127.0.0.1:8765';

export type AgentChoice = { kind: 'http'; baseUrl: string } | { kind: 'simulated'; devPin: string | null };

export interface AgentEnv {
  production: boolean;
  mock?: string;
  agentUrl?: string;
  devPin?: string;
}

export function isLoopbackUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]') && url.pathname === '/' && !url.search && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function chooseAgent(env: AgentEnv): AgentChoice {
  const baseUrl = env.agentUrl && isLoopbackUrl(env.agentUrl) ? env.agentUrl.replace(/\/+$/, '') : DEFAULT_AGENT_URL;
  if (env.production) return { kind: 'http', baseUrl };
  if (env.mock === 'true') return { kind: 'simulated', devPin: env.devPin?.trim() || null };
  return { kind: 'http', baseUrl };
}
