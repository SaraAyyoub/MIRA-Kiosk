import { instructionSteps } from '../lib/videoMedia.ts';
import { noteSpoken } from '../voice/echo.ts';

export interface SpokenExercise {
  name: string | null | undefined;
  prescribedSets: number | null | undefined;
  prescribedRepetitions: number | null | undefined;
  instructions: string | null | undefined;
}

function count(value: number, one: string, many: string): string {
  return `${value} ${value === 1 ? one : many}`;
}

function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

export function buildSpokenSegments(exercise: SpokenExercise): string[] {
  const segments: string[] = [];
  const name = exercise.name?.trim();
  if (name) segments.push(sentence(name));
  const sets = exercise.prescribedSets;
  const reps = exercise.prescribedRepetitions;
  if (typeof sets === 'number' && sets > 0 && typeof reps === 'number' && reps > 0) {
    segments.push(`${count(sets, 'set', 'sets')} of ${count(reps, 'repetition', 'repetitions')}.`);
  }
  segments.push(...instructionSteps(exercise.instructions ?? ''));
  return segments;
}

export interface SpeechEngine {
  speak(text: string, callbacks: { onEnd: () => void; onError: () => void }): void;
  cancel(): void;
  canSpeak?(): boolean;
}

export type SpeechState = 'idle' | 'speaking' | 'unavailable';

export const SPEECH_RATE = 0.9;

export class SpokenGuidanceController {
  private generation = 0;
  private remaining = 0;
  private state: SpeechState = 'idle';
  private readonly engine: SpeechEngine | null;
  private readonly onState: (state: SpeechState) => void;

  constructor(engine: SpeechEngine | null, onState: (state: SpeechState) => void) {
    this.engine = engine;
    this.onState = onState;
  }

  get supported(): boolean {
    return this.engine !== null;
  }

  get current(): SpeechState {
    return this.state;
  }

  speak(segments: string[]): void {
    if (!this.engine) return;
    this.stop();
    if (segments.length === 0) return;
    if (this.engine.canSpeak && !this.engine.canSpeak()) {
      this.setState('unavailable');
      return;
    }
    const generation = ++this.generation;
    this.remaining = segments.length;
    this.setState('speaking');
    for (const text of segments) {
      this.engine.speak(text, {
        onEnd: () => {
          if (generation !== this.generation) return;
          this.remaining -= 1;
          if (this.remaining <= 0) this.setState('idle');
        },
        onError: () => {
          if (generation !== this.generation) return;
          this.stop();
        },
      });
    }
  }

  stop(): void {
    this.generation += 1;
    this.remaining = 0;
    if (this.engine && this.state === 'speaking') this.engine.cancel();
    this.setState('idle');
  }

  private setState(next: SpeechState): void {
    if (next === this.state) return;
    this.state = next;
    this.onState(next);
  }
}

interface BrowserVoice {
  lang: string;
  localService: boolean;
  default?: boolean;
  voiceURI?: string;
}

const ON_DEVICE_URI = /^urn:moz-tts:speechd:/;

function isOnDevice(voice: BrowserVoice): boolean {
  return voice.localService || ON_DEVICE_URI.test(voice.voiceURI ?? '');
}

interface BrowserSpeech {
  speechSynthesis?: { speak(u: unknown): void; cancel(): void; getVoices?(): BrowserVoice[] };
  SpeechSynthesisUtterance?: new (text: string) => {
    rate: number;
    lang: string;
    voice: unknown;
    onend: (() => void) | null;
    onerror: (() => void) | null;
  };
}

export function pickLocalEnglishVoice<V extends BrowserVoice>(voices: V[]): V | null {
  const local = voices.filter((voice) => isOnDevice(voice) && /^en([-_]|$)/i.test(voice.lang));
  return (
    local.find((voice) => /^en[-_]US$/i.test(voice.lang) && voice.default) ??
    local.find((voice) => /^en[-_]US$/i.test(voice.lang)) ??
    local[0] ??
    null
  );
}

export function browserSpeechEngine(scope: unknown = typeof window === 'undefined' ? undefined : window): SpeechEngine | null {
  const browser = scope as BrowserSpeech | undefined;
  const synth = browser?.speechSynthesis;
  const Utterance = browser?.SpeechSynthesisUtterance;
  if (!synth || !Utterance) return null;
  const voice = () => pickLocalEnglishVoice(synth.getVoices?.() ?? []);
  return {
    canSpeak: () => voice() !== null,
    speak(text, { onEnd, onError }) {
      const selected = voice();
      if (!selected) {
        onError();
        return;
      }
      const utterance = new Utterance(text);
      utterance.voice = selected;
      utterance.rate = SPEECH_RATE;
      utterance.lang = selected.lang;
      utterance.onend = onEnd;
      utterance.onerror = onError;
      noteSpoken(text);
      synth.speak(utterance);
    },
    cancel() {
      synth.cancel();
    },
  };
}
