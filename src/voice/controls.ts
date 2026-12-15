import { plain } from './facts.ts';
import { exactCommand, matchCommand, type VoiceCommandId } from './match.ts';

const BEFORE = /^(?:(?:hey|okay|ok|please|so|and|now|well|um|uh|just|can you|could you|would you|will you|can we|could we|can i|could i|may i|i want to|i wanna|i would like to|i'd like to|i need to|let's|let us|you can)\s+)+/;
const AFTER = /(?:\s+(?:please|now|for me|thanks|thank you|then|mira|a bit|a little))+$/;
const NO = /\b(don't|do not|not|never|no|isn't|wasn't|won't|didn't|if|when|why|how|what|which|who|where|did|should)\b/;

const WAYS: readonly { id: VoiceCommandId; test: RegExp }[] = [
  { id: 'more-rest', test: /\b(more|longer|extra|another|additional)\b.*\b(rest|time|seconds|minute|break)\b|\brest\b.*\b(more|longer)\b|\bextend\b.*\brest\b/ },
  { id: 'watch-demo', test: /\b(show|play|see|watch)\b.*\b(video|demo|demonstration)\b|\bshow me (again|how|the exercise)\b/ },
  { id: 'play-video', test: /\b(show|play|see|watch)\b.*\b(video|demo|demonstration)\b|\bshow me (again|how|the exercise)\b/ },
  { id: 'skip-exercise', test: /^(skip|go|move|jump)( on)? to the next( one| exercise)?\b/ },
  { id: 'play-audio', test: /\b(read|repeat|say|tell me)\b.*\b(instructions?|steps)\b/ },
  { id: 'leave-exercise', test: /\b(go|take me|bring me)? ?(back )?to the (plan|list|exercise list|exercises)\b|\bshow\b.*\b(plan|list)\b/ },
  { id: 'back-to-plan', test: /\b(go|take me|bring me)? ?(back )?to the (plan|list|exercise list|exercises)\b|\bshow\b.*\b(plan|list)\b/ },
];

const PAUSE = /^(pause|pause (the )?(session|exercise)|stop|stop stop|hold on|wait|wait a (minute|moment|second)|one (moment|second|minute)|give me a (minute|moment|second)|stop for a (minute|moment|second)|take a (short )?pause)$/;

export function politeCore(text: string): string {
  return plain(text).replace(BEFORE, '').replace(AFTER, '').trim();
}

export function controlFor(text: string, active: readonly VoiceCommandId[], named: boolean): VoiceCommandId | null {
  const exact = exactCommand(text, active) ?? exactCommand(politeCore(text), active);
  if (exact) return exact;
  const heard = plain(text);
  const core = politeCore(text);
  if (/\b(don't|do not|never)\b/.test(heard)) return null;
  if (named || core.split(' ').length <= 8) {
    const way = WAYS.find(({ id, test }) => active.includes(id) && test.test(core));
    if (way) return way.id;
  }
  if (!named || NO.test(heard)) return null;
  return matchCommand(core, active);
}

export const wantsPause = (text: string): boolean => PAUSE.test(politeCore(text)) || PAUSE.test(plain(text));
