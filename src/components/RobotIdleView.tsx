import type { StartChoice } from '../robot/mission';
import type { RobotSession } from '../robot/robotState';
import { useAssistantContext, useVoiceCommands } from '../voice/registry';
import { Icon } from './Icon';

const TEXT: Record<RobotSession, string> = {
  available: 'Say “start” to begin here, or “come to me”.',
  completed_today: "Today's session is complete. Well done!",
  none: 'There are no exercises to do right now.',
  active: 'Starting your session…',
};

interface Props {
  session: RobotSession;
  busy: boolean;
  error: string | null;
  onStart: (choice: StartChoice) => void;
}

export function RobotIdleView({ session, busy, error, onStart }: Props) {
  const starting = busy || session === 'active';
  const enabled = !starting && session === 'available';
  useVoiceCommands([
    { id: 'start', run: () => onStart('stay'), enabled },
    { id: 'start-here', run: () => onStart('stay'), enabled },
    { id: 'come-to-me', run: () => onStart('come'), enabled },
  ]);
  useAssistantContext({
    screen: 'robot idle screen',
    status: `${TEXT[session]}${session === 'available' ? '' : ' A new session is started from the MIRA phone app.'}`,
  });
  return (
    <main className="screen screen-center">
      <div className="card status-card robot-idle">
        <span className={`icon-circle icon-circle-xl ${session === 'completed_today' ? 'robot-idle-done' : ''}`}>
          <Icon name={session === 'completed_today' ? 'checkCircle' : 'heartPulse'} />
        </span>
        <h1 className="display">
          <span className="accent">MIRA</span> is ready
        </h1>
        <p className="lead">{TEXT[session]}</p>
        {error ? (
          <p className="message message-error" role="alert">
            <Icon name="alert" /> {error}
          </p>
        ) : null}
        {session === 'available' || session === 'active' ? (
          <button className="btn btn-primary btn-lg robot-start" onClick={() => onStart('stay')} disabled={starting}>
            {starting ? (
              <>
                <span className="spinner spinner-sm" aria-hidden /> Starting…
              </>
            ) : (
              <>
                Start here <Icon name="arrowRight" />
              </>
            )}
          </button>
        ) : null}
        {enabled ? (
          <button className="btn btn-outline btn-lg robot-come" onClick={() => onStart('come')}>
            Come to me
          </button>
        ) : null}
      </div>
    </main>
  );
}
