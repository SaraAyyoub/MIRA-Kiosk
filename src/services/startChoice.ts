import { supabase } from '../lib/supabase';
import type { StartChoice } from '../robot/mission';
import { parseStartMessage, START_EVENT, startChannelName, TAKEN_EVENT } from '../robot/startChoice';

export function listenForStartChoice(sessionId: string, onChoice: (choice: StartChoice) => void): () => void {
  const channel = supabase.channel(startChannelName(sessionId));
  channel
    .on('broadcast', { event: START_EVENT }, (message) => {
      const received = parseStartMessage(message.payload);
      if (!received) return;
      void channel.send({ type: 'broadcast', event: TAKEN_EVENT, payload: { id: received.id } });
      onChoice(received.choice);
    })
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}
