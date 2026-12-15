import { useEffect, useRef, useState, type ReactNode } from 'react';

import { browserSpeechEngine } from '../speech/spokenGuidance';
import { fetchPower } from '../robot/power';
import { powerConfig } from '../robot/energyFlow';
import { askAssistant, buildTurn, type AssistantContext, type Exchange } from './assistant';
import { overlapsOwnSpeech, pollVoice, type HeardEvent } from './client';
import { controlFor, wantsPause } from './controls';
import { soundsLikeOwnSpeech } from './echo';
import { answerQuestion, batteryText, soundsUnwell } from './facts';
import { exactCommand, matchCommand, tokens } from './match';
import { VoiceStatusContext } from './voiceStatusContext';
import { addressedToMira } from './wake';
import {
  activeCommands,
  assistantSettings,
  latestContext,
  mergedFacts,
  useVoiceCommands,
  VoiceContext,
  voiceSettings,
  type Entry,
  type Registry,
  type VoiceCommand,
} from './registry';

const POLL_MS = 400;
const OFFLINE_RETRY_MS = 3000;
const SPEECH_CHECK_MS = 150;
const CONFIRM_TIMEOUT_MS = 10_000;
const TOAST_MS = 3000;
const REPLY_TOAST_MS = 8000;
const LISTENING = "Yes? I'm listening.";
const LISTEN_WINDOW_MS = 10_000;
const ECHO_WINDOW_MS = 5000;
const ECHO_MIN_WORDS = 4;
const HISTORY_MS = 120_000;
const HISTORY_KEEP = 2;
const NO_ANSWER = "Sorry, I can't answer that right now. You can ask me about your exercise, or ask your physiotherapist.";
const STILL_THINKING = 'One moment, I am still thinking.';
const PAUSED = "Okay, let's pause. Take your time.";
const UNWELL_REPLY = "Please stop and sit down if you need to. If you have chest pain or can't breathe, call for help right away. Tell your physiotherapist how you feel.";

type Toast = { label: string; text: string; tone: 'hit' | 'miss' | 'mira'; at: number; ms: number };
type Rest = { reply: string; urgent: boolean; onResume?: () => void; end?: VoiceCommand };

export function VoiceProvider({ children }: { children: ReactNode }) {
  const [config] = useState(voiceSettings);
  const [assistant] = useState(assistantSettings);
  const entries = useRef(new Map<number, Entry>());
  const contexts = useRef(new Map<number, { order: number; context: AssistantContext }>());
  const counter = useRef(0);
  const lastSpeech = useRef(0);
  const asking = useRef(false);
  const listeningUntil = useRef(0);
  const history = useRef<(Exchange & { at: number })[]>([]);
  const confirmTimer = useRef<number | null>(null);
  const runRef = useRef<(command: VoiceCommand) => void>(() => undefined);
  const [online, setOnline] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [rest, setRest] = useState<Rest | null>(null);
  const [registry] = useState<Registry>(() => ({
    nextKey: () => ++counter.current,
    set: (key, entry) => {
      entries.current.set(key, entry);
    },
    remove: (key) => {
      entries.current.delete(key);
    },
    setContext: (key, context) => {
      if (context === null) {
        contexts.current.delete(key);
        return;
      }
      const known = contexts.current.get(key);
      contexts.current.set(key, { order: known?.order ?? ++counter.current, context });
    },
  }));

  useEffect(() => {
    if (!config.enabled) return;
    const timer = window.setInterval(() => {
      if (window.speechSynthesis?.speaking) lastSpeech.current = Date.now();
    }, SPEECH_CHECK_MS);
    return () => window.clearInterval(timer);
  }, [config.enabled]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!config.enabled) return;
    const engine = browserSpeechEngine();
    const say = (text: string, then?: () => void) => {
      lastSpeech.current = Date.now();
      if (!engine || (engine.canSpeak && !engine.canSpeak())) {
        then?.();
        return;
      }
      engine.speak(text, {
        onEnd: () => {
          lastSpeech.current = Date.now();
          then?.();
        },
        onError: () => then?.(),
      });
    };
    const clearConfirm = () => {
      if (confirmTimer.current !== null) window.clearTimeout(confirmTimer.current);
      confirmTimer.current = null;
    };
    const armConfirm = () => {
      clearConfirm();
      confirmTimer.current = window.setTimeout(() => {
        confirmTimer.current = null;
        activeCommands(entries.current.values()).find((command) => command.id === 'no')?.run();
      }, CONFIRM_TIMEOUT_MS);
    };
    const run = (command: VoiceCommand) => {
      if (command.id === 'yes' || command.id === 'no') clearConfirm();
      command.run();
      if (command.confirm) say(`Are you sure you want to ${command.confirm}?`, armConfirm);
    };
    runRef.current = run;

    const tell = (said: string, reply: string) => {
      const now = Date.now();
      history.current = [...history.current.filter((item) => now - item.at < HISTORY_MS), { said, reply, at: now }].slice(-HISTORY_KEEP);
      setToast({ label: 'MIRA', text: reply, tone: 'mira', at: now, ms: REPLY_TOAST_MS });
      say(reply);
    };
    const pause = (reply: string, urgent: boolean) => {
      const context = latestContext(contexts.current.values());
      const end = activeCommands(entries.current.values()).find((command) => command.id === 'end-session');
      context?.onPause?.();
      engine?.cancel();
      say(reply);
      setRest({ reply, urgent, onResume: context?.onResume, end });
    };
    const askMira = (text: string, unwell: boolean) => {
      if (asking.current && !unwell) {
        tell(text, STILL_THINKING);
        return;
      }
      asking.current = true;
      const now = Date.now();
      const recent = history.current.filter((item) => now - item.at < HISTORY_MS && item.reply !== STILL_THINKING);
      void askAssistant(assistant.url, buildTurn(text, mergedFacts(contexts.current.values()), [], recent))
        .then((answer) => {
          if (answer?.reply && answer.pause) pause(answer.reply, answer.kind === 'safety');
          else if (unwell) pause(UNWELL_REPLY, true);
          else tell(text, answer?.reply ?? NO_ANSWER);
        })
        .finally(() => {
          asking.current = false;
        });
    };

    const handle = (event: HeardEvent, receivedMs: number) => {
      const whileTalking = overlapsOwnSpeech(event, receivedMs, lastSpeech.current);
      const maybeEcho = whileTalking || (tokens(event.text).length >= ECHO_MIN_WORDS && overlapsOwnSpeech(event, receivedMs, lastSpeech.current, ECHO_WINDOW_MS));
      if (maybeEcho && soundsLikeOwnSpeech(event.text, receivedMs)) return;
      const commands = activeCommands(entries.current.values());
      const ids = commands.map((command) => command.id);
      const name = addressedToMira(event.text);
      const named = name ?? (receivedMs < listeningUntil.current ? event.text : null);
      const said = named ?? event.text;
      const heard = (tone: 'hit' | 'miss', label = 'Heard') => setToast({ label, text: event.text, tone, at: receivedMs, ms: TOAST_MS });

      if (assistant.enabled && soundsUnwell(said)) {
        listeningUntil.current = 0;
        heard('miss');
        askMira(said, true);
        return;
      }
      const id = assistant.enabled
        ? whileTalking && named === null
          ? exactCommand(event.text, ids)
          : controlFor(said, ids, named !== null)
        : (exactCommand(event.text, ids) ?? (whileTalking ? null : matchCommand(event.text, ids)));
      const command = id === null ? undefined : commands.find((c) => c.id === id);
      if (command) {
        listeningUntil.current = 0;
        heard('hit');
        run(command);
        return;
      }
      const facts = mergedFacts(contexts.current.values());
      if (assistant.enabled && facts.plan && wantsPause(said)) {
        listeningUntil.current = 0;
        heard('hit');
        pause(PAUSED, false);
        return;
      }
      if (whileTalking && named === null) return;
      if (!assistant.enabled) {
        heard('miss', 'Not a command');
        return;
      }
      listeningUntil.current = 0;
      if (named === '') {
        heard('miss');
        say(LISTENING, () => {
          listeningUntil.current = Date.now() + LISTEN_WINDOW_MS;
        });
        return;
      }
      const answer = answerQuestion(said, facts, named !== null, receivedMs);
      if (answer && 'say' in answer) {
        tell(said, answer.say);
        return;
      }
      if (answer) {
        void (powerConfig.enabled ? fetchPower(powerConfig.url) : Promise.resolve(null)).then((power) => tell(said, batteryText(power?.ups ?? null)));
        return;
      }
      if (named === null) {
        if (facts.plan) heard('miss', 'To ask me, start with “Mira”. Heard');
        return;
      }
      heard('miss');
      askMira(said, false);
    };

    let stopped = false;
    let seq = -1;
    let timer = 0;
    const loop = async () => {
      if (stopped) return;
      const poll = await pollVoice(config.url, Math.max(seq, 0));
      if (stopped) return;
      setOnline(poll !== null);
      if (poll) {
        const receivedMs = Date.now();
        if (seq < 0 || poll.latest < seq) {
          seq = poll.latest;
        } else {
          for (const event of poll.events) {
            if (event.seq <= seq) continue;
            seq = event.seq;
            handle(event, receivedMs);
          }
          seq = Math.max(seq, poll.latest);
        }
      }
      timer = window.setTimeout(() => void loop(), poll ? POLL_MS : OFFLINE_RETRY_MS);
    };
    void loop();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      clearConfirm();
    };
  }, [config, assistant]);

  const resume = () => {
    const onResume = rest?.onResume;
    setRest(null);
    onResume?.();
  };
  const endFromRest = () => {
    const end = rest?.end;
    const onResume = rest?.onResume;
    setRest(null);
    onResume?.();
    if (end) runRef.current(end);
  };

  return (
    <VoiceContext.Provider value={registry}>
      <VoiceStatusContext.Provider value={{ enabled: config.enabled, online }}>{children}</VoiceStatusContext.Provider>
      {rest ? <RestPanel rest={rest} onResume={resume} onEnd={rest.end ? endFromRest : undefined} /> : null}
      {toast ? (
        <p className={`voice-toast ${toast.tone === 'miss' ? 'voice-toast-miss' : ''} ${toast.tone === 'mira' ? 'voice-toast-mira' : ''}`} role="status" aria-live="polite">
          {toast.label}: “{toast.text}”
        </p>
      ) : null}
    </VoiceContext.Provider>
  );
}

function RestPanel({ rest, onResume, onEnd }: { rest: Rest; onResume: () => void; onEnd?: () => void }) {
  useVoiceCommands(
    [
      { id: 'resume', run: onResume },
      ...(onEnd ? [{ id: 'end-session' as const, run: onEnd }] : []),
    ],
    { exclusive: true },
  );
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="rest-panel-title">
      <div className={`card dialog ${rest.urgent ? 'rest-urgent' : ''}`}>
        <h2 id="rest-panel-title" className="dialog-title">
          {rest.urgent ? 'Please stop and rest' : "Let's take a rest"}
        </h2>
        <p className="dialog-message">{rest.reply}</p>
        <p className="dialog-message rest-hint">When you feel OK, say “I’m OK” or tap Continue.</p>
        <div className="dialog-actions">
          {onEnd ? (
            <button type="button" className="btn btn-secondary" onClick={onEnd}>
              End Session
            </button>
          ) : null}
          <button type="button" className="btn btn-primary" onClick={onResume}>
            I’m OK — Continue
          </button>
        </div>
      </div>
    </div>
  );
}
