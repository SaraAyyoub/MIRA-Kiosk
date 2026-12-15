import { createContext } from 'react';

export const VoiceStatusContext = createContext<{ enabled: boolean; online: boolean }>({
  enabled: false,
  online: false,
});
