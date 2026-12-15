import { useContext } from 'react';

import { Icon } from '../components/Icon';
import { VoiceStatusContext } from './voiceStatusContext';

export function VoiceBadge() {
  const { enabled, online } = useContext(VoiceStatusContext);
  if (!enabled) return null;
  return (
    <span className={`voice-badge ${online ? 'voice-badge-on' : ''}`} role="status">
      <Icon name="volume" /> {online ? 'Listening' : 'Voice off'}
    </span>
  );
}
