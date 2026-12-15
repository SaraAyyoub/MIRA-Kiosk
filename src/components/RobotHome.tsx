import { useEffect, useState } from 'react';

import type { StartChoice } from '../robot/mission';
import {
  POLL_LINKED_MS,
  POLL_UNLINKED_MS,
  qrRenewDelayMs,
  secondsLeft,
  type RobotState,
} from '../robot/robotState';
import { fetchRobotState, requestLinkQr, startLinkedSession } from '../services/kiosk';
import { LinkQrView } from './LinkQrView';
import { PairView } from './PairView';
import { RobotIdleView } from './RobotIdleView';
import { StatusView } from './StatusView';

const RETRY_AFTER_ERROR_MS = 10_000;

interface Props {
  refreshKey: number;
  onSessionStarted: () => void;
  onLinkedChange: (linked: boolean) => void;
  onChoose: (choice: StartChoice | null) => void;
}

export function RobotHome({ refreshKey, onSessionStarted, onLinkedChange, onChoose }: Props) {
  const [state, setState] = useState<RobotState | null>(null);
  const [offline, setOffline] = useState(false);
  const [useCode, setUseCode] = useState(false);
  const [qr, setQr] = useState<{ payload: string; expiresAt: number } | null>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    const check = async () => {
      let delay = POLL_UNLINKED_MS;
      try {
        const next = await fetchRobotState();
        if (!active) return;
        setState(next);
        setOffline(false);
        if (next?.linked) delay = POLL_LINKED_MS;
      } catch {
        if (!active) return;
        setOffline(true);
      }
      timer = window.setTimeout(() => void check(), delay);
    };
    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [refreshKey]);

  const linked = state?.linked ?? false;
  useEffect(() => onLinkedChange(linked), [linked, onLinkedChange]);

  const sessionActive = state?.session === 'active';
  useEffect(() => {
    if (sessionActive) onSessionStarted();
  }, [sessionActive, onSessionStarted]);

  const needsQr = state !== null && !state.linked && !useCode;
  useEffect(() => {
    if (!needsQr) return;
    let active = true;
    let timer: number | undefined;
    const renew = async () => {
      const result = await requestLinkQr();
      if (!active) return;
      if (result.ok) {
        setQr({ payload: result.qr, expiresAt: Date.now() + result.expiresInSeconds * 1000 });
        setNow(Date.now());
        setQrError(null);
        timer = window.setTimeout(() => void renew(), qrRenewDelayMs(result.expiresInSeconds));
      } else if (result.code === 'rate_limited') {
        timer = window.setTimeout(() => void renew(), (result.retryAfterSeconds ?? 5) * 1000);
      } else if (result.code !== 'already_linked') {
        setQr(null);
        setQrError(result.message);
        timer = window.setTimeout(() => void renew(), RETRY_AFTER_ERROR_MS);
      }
    };
    void renew();
    return () => {
      active = false;
      window.clearTimeout(timer);
      setQr(null);
    };
  }, [needsQr, refreshKey]);

  const showingQr = qr !== null;
  useEffect(() => {
    if (!showingQr) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [showingQr]);

  useEffect(() => onChoose(null), [onChoose]);

  async function start(choice: StartChoice) {
    if (starting) return;
    onChoose(choice);
    setStarting(true);
    setStartError(null);
    const result = await startLinkedSession();
    if (result.ok) {
      onSessionStarted();
      return;
    }
    onChoose(null);
    setStarting(false);
    setStartError(result.message);
  }

  if (useCode) {
    return <PairView onPaired={onSessionStarted} onBack={() => setUseCode(false)} />;
  }
  if (state === null) {
    return offline ? (
      <StatusView title="MIRA" message="MIRA cannot reach the server right now. Trying again…" tone="error" />
    ) : (
      <StatusView title="MIRA" message="Starting…" busy />
    );
  }
  if (!state.linked) {
    return (
      <LinkQrView
        qr={qr?.payload ?? null}
        secondsLeft={qr ? secondsLeft(qr.expiresAt, now) : null}
        error={qrError}
        onUseCode={() => setUseCode(true)}
      />
    );
  }
  return <RobotIdleView session={state.session} busy={starting} error={startError} onStart={(choice) => void start(choice)} />;
}
