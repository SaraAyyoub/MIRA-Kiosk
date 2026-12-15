import { Icon } from './Icon';

interface Props {
  supported: boolean;
  hasContent: boolean;
  speaking: boolean;
  unavailable: boolean;
  onListen: () => void;
  onStop: () => void;
}

export function SpokenGuidance({ supported, hasContent, speaking, unavailable, onListen, onStop }: Props) {
  if (!supported || !hasContent || unavailable) return null;

  return speaking ? (
    <button className="btn btn-outline btn-lg" onClick={onStop} aria-label="Stop spoken instructions">
      <Icon name="stop" /> Stop
    </button>
  ) : (
    <button className="btn btn-outline btn-lg" onClick={onListen} aria-label="Play spoken instructions">
      <Icon name="volume" /> Listen
    </button>
  );
}
