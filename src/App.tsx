import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';

import { adminItems } from './admin/visibility';
import { AdminMenu } from './components/AdminMenu';
import { Backdrop } from './components/Backdrop';
import { KioskHeader, type HeaderTone } from './components/KioskHeader';
import { LoginView } from './components/LoginView';
import { MissionGate } from './components/MissionGate';
import { RobotHome } from './components/RobotHome';
import { SessionRunner } from './components/SessionRunner';
import { StatusView } from './components/StatusView';
import { useFitToScreen } from './lib/fitToScreen';
import { configError, supabase } from './lib/supabase';
import { finishSessionEnergy, startSessionEnergy } from './robot/energyFlow';
import { COMPLETE_LEAVE_DELAY_MS, endMission, readMissionConfig, SESSION_CHECK_MS, startedSinceBoot, type EndReason, type StartChoice } from './robot/mission';
import { fetchMyActiveSession, fetchMyKioskName, fetchMyRole, signOut, unlinkRobot } from './services/kiosk';
import type { KioskView } from './types';

const missionConfig = readMissionConfig({
  enabled: import.meta.env.VITE_MIRA_MISSION_ENABLED as string | undefined,
  url: import.meta.env.VITE_MIRA_MISSION_URL as string | undefined,
});
const BOOTED_AT = Date.now();

function headerStatus(view: KioskView): { tone: HeaderTone; label: string } {
  switch (view.kind) {
    case 'ready':
      return { tone: 'ready', label: 'System Ready' };
    case 'connected':
      return { tone: 'connected', label: 'Session Connected' };
    case 'loading':
      return { tone: 'busy', label: 'Starting…' };
    case 'error':
      return { tone: 'offline', label: 'Connection Problem' };
    default:
      return { tone: 'setup', label: 'Setup Required' };
  }
}

export default function App() {
  const [view, setView] = useState<KioskView>(
    configError ? { kind: 'config-error', message: configError } : { kind: 'loading' },
  );
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const [deviceName, setDeviceName] = useState<string | null>(null);
  const [robotLinked, setRobotLinked] = useState(false);
  const [startChoice, setStartChoice] = useState<StartChoice | null>(null);
  const [robotRefresh, setRobotRefresh] = useState(0);
  const [adminAllowed, setAdminAllowed] = useState(true);
  const [adminRequest, setAdminRequest] = useState<'wifi' | null>(null);
  const clearAdminRequest = useCallback(() => setAdminRequest(null), []);
  const requestId = useRef(0);
  const appRef = useRef<HTMLDivElement>(null);
  useFitToScreen(appRef);

  useEffect(() => {
    if (configError) return;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setAuthSession(data.session);
      setView(data.session ? { kind: 'loading' } : { kind: 'signed-out' });
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setAuthSession(session);
      if (!session) setView({ kind: 'signed-out' });
      else if (event === 'SIGNED_IN') setView({ kind: 'loading' });
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const resolve = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const role = await fetchMyRole();
      if (id !== requestId.current) return;
      if (role !== 'kiosk') {
        setView({ kind: 'not-kiosk' });
        return;
      }
      const session = await fetchMyActiveSession();
      if (id !== requestId.current) return;
      setView(session ? { kind: 'connected', session } : { kind: 'ready' });
    } catch {
      if (id === requestId.current) {
        setView({ kind: 'error', message: 'MIRA could not reach the server. Check the connection and try again.' });
      }
    }
  }, []);

  const userId = authSession?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    // oxlint-disable-next-line react/set-state-in-effect
    void resolve();
    void fetchMyKioskName(userId).then(setDeviceName).catch(() => setDeviceName(null));
  }, [userId, resolve]);

  const reload = useCallback(() => {
    setView({ kind: 'loading' });
    void resolve();
  }, [resolve]);

  const missionSession = useRef<string | null>(null);
  const leaveTimer = useRef<number | undefined>(undefined);
  const leave = useCallback((sessionId: string, reason: EndReason) => {
    if (missionConfig.enabled) void endMission(missionConfig.url, sessionId, reason);
    void finishSessionEnergy(sessionId);
  }, []);

  const connectedId = view.kind === 'connected' ? view.session.sessionId : null;
  useEffect(() => {
    if (view.kind === 'loading' || view.kind === 'error') return;
    const previous = missionSession.current;
    if (previous && previous !== connectedId) {
      window.clearTimeout(leaveTimer.current);
      leave(previous, 'ended');
    }
    missionSession.current = connectedId;
    if (connectedId) startSessionEnergy(connectedId);
  }, [view.kind, connectedId, leave]);

  useEffect(() => {
    if (!missionConfig.enabled || !connectedId) return;
    let active = true;
    const timer = window.setInterval(() => {
      void fetchMyActiveSession()
        .then((session) => {
          if (active && session?.sessionId !== connectedId) reload();
        })
        .catch(() => undefined);
    }, SESSION_CHECK_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [connectedId, reload]);

  const handleSessionComplete = useCallback(
    (sessionId: string) => {
      window.clearTimeout(leaveTimer.current);
      leaveTimer.current = window.setTimeout(() => leave(sessionId, 'completed'), COMPLETE_LEAVE_DELAY_MS);
    },
    [leave],
  );

  const handleSignOut = useCallback(() => {
    requestId.current++;
    void signOut();
  }, []);

  const handleUnlink = useCallback(async () => {
    const result = await unlinkRobot();
    if (result.ok) setRobotRefresh((n) => n + 1);
    return result;
  }, []);

  let content;
  switch (view.kind) {
    case 'config-error':
      content = <StatusView title="Kiosk not configured" message={view.message} tone="error" />;
      break;
    case 'loading':
      content = <StatusView title="MIRA" message="Starting…" busy />;
      break;
    case 'signed-out':
      content = <LoginView />;
      break;
    case 'not-kiosk':
      content = (
        <StatusView title="Not a kiosk account" message="This account cannot be used on the MIRA kiosk." tone="error">
          <button className="btn btn-secondary" onClick={handleSignOut}>
            Sign out
          </button>
        </StatusView>
      );
      break;
    case 'ready':
      content = <RobotHome refreshKey={robotRefresh} onSessionStarted={reload} onLinkedChange={setRobotLinked} onChoose={setStartChoice} />;
      break;
    case 'connected':
      content = (
        <MissionGate
          key={view.session.sessionId}
          config={missionConfig}
          sessionId={view.session.sessionId}
          autoStart={startedSinceBoot(view.session.startedAt, BOOTED_AT)}
          choice={startChoice}
          onClosed={reload}
        >
          <SessionRunner
            session={view.session}
            onClosed={reload}
            onAdminAllowedChange={setAdminAllowed}
            onSessionComplete={handleSessionComplete}
          />
        </MissionGate>
      );
      break;
    case 'error':
      content = (
        <StatusView title="Connection problem" message={view.message} tone="error">
          <button className="btn btn-primary" onClick={reload}>
            Try again
          </button>
          <button className="btn btn-outline" onClick={() => setAdminRequest('wifi')}>
            Wi-Fi Settings (admin)
          </button>
        </StatusView>
      );
      break;
  }

  const signedIn = authSession !== null && view.kind !== 'signed-out' && view.kind !== 'config-error';
  const adminMenuItems = adminItems(view.kind, signedIn, adminAllowed, robotLinked);

  return (
    <div className="app" ref={appRef}>
      <Backdrop />
      <KioskHeader status={headerStatus(view)}>
        {adminMenuItems.length > 0 ? (
          <AdminMenu
            items={adminMenuItems}
            deviceName={signedIn ? deviceName : null}
            onSignOut={handleSignOut}
            onUnlink={handleUnlink}
            request={adminRequest}
            onRequestHandled={clearAdminRequest}
          />
        ) : null}
      </KioskHeader>
      {content}
    </div>
  );
}
