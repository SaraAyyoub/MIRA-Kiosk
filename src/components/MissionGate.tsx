import { useEffect, useRef, useState, type ReactNode } from 'react';

import {
  AGENT_MISSING_AFTER,
  MISSION_POLL_MS,
  missionScreen,
  missionStatus,
  START_HERE_AFTER_S,
  startHere,
  startMission,
  type MissionConfig,
  type MissionStatus,
  type StartChoice,
} from '../robot/mission';
import { updateSession } from '../services/kiosk';
import { listenForStartChoice } from '../services/startChoice';
import { useAssistantContext, useVoiceCommands } from '../voice/registry';
import { StatusView } from './StatusView';

const SESSION_GONE = new Set(['session_not_active', 'session_not_available']);
const RUNNING = new Set(['starting_robot', 'undocking', 'searching', 'starting_ai', 'session', 'failed']);

type Request = 'none' | StartChoice;

interface Props {
  config: MissionConfig;
  sessionId: string;
  autoStart: boolean;
  choice: StartChoice | null;
  onClosed: () => void;
  children: ReactNode;
}

export function MissionGate({ config, sessionId, autoStart, choice, onClosed, children }: Props) {
  const [status, setStatus] = useState<MissionStatus | null>(null);
  const [ready, setReady] = useState(!config.enabled);
  const [request, setRequest] = useState<Request>(choice ?? 'none');
  const [secondsLeft, setSecondsLeft] = useState(START_HERE_AFTER_S);
  const [asking, setAsking] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const misses = useRef(0);

  useEffect(() => {
    if (ready) return;
    let active = true;
    let timer: number | undefined;
    const check = async (first: boolean) => {
      const next = first && request !== 'none'
        ? await startMission(config.url, sessionId, undefined, request === 'stay')
        : await missionStatus(config.url);
      if (!active) return;
      if (next === null) {
        misses.current += 1;
        if (misses.current >= AGENT_MISSING_AFTER) {
          setReady(true);
          return;
        }
      } else {
        misses.current = 0;
        setStatus(next);
        if (next.sessionId === sessionId && next.state === 'session') {
          setReady(true);
          return;
        }
      }
      const refused = first && request !== 'none' && next?.sessionId !== sessionId;
      timer = window.setTimeout(() => void check(refused), MISSION_POLL_MS);
    };
    void check(true);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [config.url, sessionId, ready, request]);

  const running = status !== null && status.sessionId === sessionId && RUNNING.has(status.state);
  const waiting = request === 'none' && !running;
  const counting = autoStart && waiting && status !== null && !ready && !confirmEnd;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setTimeout(() => {
      if (secondsLeft > 1) setSecondsLeft(secondsLeft - 1);
      else setRequest('stay');
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [counting, secondsLeft]);
  const screen = waiting
    ? { title: 'Your session is ready', message: autoStart ? `Starting here in ${secondsLeft}…` : 'Choose how to start.', busy: false, tone: undefined, offerHere: false }
    : missionScreen(status, sessionId);
  const open = ready || screen === null;

  const here = async () => {
    setAsking(true);
    const next = await startHere(config.url, sessionId);
    if (next) setStatus(next);
    setAsking(false);
  };

  const onPhoneChoice = useRef<(chosen: StartChoice) => void>(() => {});
  useEffect(() => {
    onPhoneChoice.current = (chosen) => {
      if (waiting) setRequest(chosen);
      else if (chosen === 'stay' && screen?.offerHere === true && !asking) void here();
    };
  });
  useEffect(() => {
    if (ready) return;
    return listenForStartChoice(sessionId, (chosen) => onPhoneChoice.current(chosen));
  }, [ready, sessionId]);

  const end = async () => {
    setAsking(true);
    setEndError(null);
    const response = await updateSession({ action: 'end_session', sessionId });
    setAsking(false);
    if (response.ok || (response.code !== null && SESSION_GONE.has(response.code))) {
      onClosed();
      return;
    }
    setConfirmEnd(false);
    setEndError(response.message);
  };

  useVoiceCommands([
    { id: 'come-to-me', run: () => setRequest('come'), enabled: !open && waiting && !confirmEnd },
    { id: 'start-here', run: () => setRequest('stay'), enabled: !open && waiting && !confirmEnd },
    { id: 'start', run: () => setRequest('stay'), enabled: !open && waiting && !confirmEnd },
    { id: 'start-here', run: () => void here(), enabled: !open && !waiting && screen?.offerHere === true && !confirmEnd && !asking },
  ]);
  useAssistantContext(open ? null : { screen: waiting ? 'choosing how to start' : 'MIRA is coming to the patient' });

  if (open || screen === null) return <>{children}</>;
  return (
    <StatusView title={screen.title} message={endError ?? screen.message} busy={screen.busy || asking} tone={screen.tone}>
      {waiting && !confirmEnd ? (
        <>
          <button className="btn btn-primary btn-lg" onClick={() => setRequest('stay')}>
            Start here
          </button>
          <button className="btn btn-outline btn-lg" onClick={() => setRequest('come')}>
            Come to me
          </button>
        </>
      ) : null}
      {screen.offerHere && !confirmEnd ? (
        <button className="btn btn-primary btn-lg" disabled={asking} onClick={() => void here()}>
          Start the session here
        </button>
      ) : null}
      {confirmEnd ? (
        <>
          <button className="btn btn-danger btn-lg" disabled={asking} onClick={() => void end()}>
            Yes, end the session
          </button>
          <button className="btn btn-secondary btn-lg" disabled={asking} onClick={() => setConfirmEnd(false)}>
            Keep going
          </button>
        </>
      ) : (
        <button className="btn btn-secondary" disabled={asking} onClick={() => setConfirmEnd(true)}>
          End session
        </button>
      )}
    </StatusView>
  );
}
