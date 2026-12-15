import { useEffect, useState, type ReactNode } from 'react';

import mark from '../assets/branding/mira-mark.png';
import { formatClockTime, formatLongDate } from '../lib/format';
import { VoiceBadge } from '../voice/VoiceStatus';
import { PowerStatusBar } from './PowerStatus';

export type HeaderTone = 'ready' | 'connected' | 'busy' | 'offline' | 'setup';

interface Props {
  status: { tone: HeaderTone; label: string };
  children?: ReactNode;
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const schedule = () => {
      timer = window.setTimeout(() => {
        setNow(new Date());
        schedule();
      }, 60_000 - (Date.now() % 60_000) + 50);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}

export function KioskHeader({ status, children }: Props) {
  const now = useNow();
  return (
    <header className="topbar">
      <div className="brand">
        <img className="brand-mark" src={mark} alt="" />
        <div className="brand-text">
          <span className="brand-name">MIRA</span>
          <span className="brand-tagline">Mobile Interactive Rehabilitation Assessment</span>
        </div>
      </div>
      <div className="topbar-end">
        <VoiceBadge />
        <PowerStatusBar />
        <div className="clock">
          <time className="clock-time" dateTime={now.toISOString()}>
            {formatClockTime(now)}
          </time>
          <span className="clock-date">{formatLongDate(now)}</span>
        </div>
        <div className={`status-pill status-${status.tone}`} role="status">
          <span className="status-dot" aria-hidden />
          {status.label}
        </div>
        {children}
      </div>
    </header>
  );
}
