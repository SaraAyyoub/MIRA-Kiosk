import { createPortal } from 'react-dom';

import { Icon } from './Icon';

export function MonitorNotice({ text }: { text: string | null }) {
  if (!text) return null;
  return createPortal(
    <div className="monitor-notice" role="status" aria-live="polite">
      <Icon name="alert" />
      <span>{text}</span>
    </div>,
    document.body,
  );
}
