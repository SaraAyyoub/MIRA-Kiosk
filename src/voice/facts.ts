import { scoreComment } from '../execution/scoreSpeech.ts';
import { tokens } from './match.ts';

export interface PlanExercise {
  name: string;
  sets: number;
  reps: number;
  restSeconds: number;
  instructions: string;
  therapist: string | null;
  status: 'pending' | 'active' | 'completed' | 'skipped';
  score: number | null;
}

export interface Plan {
  firstName: string | null;
  startedAtMs: number | null;
  exercises: PlanExercise[];
}

export interface Facts {
  screen?: string;
  status?: string | null;
  exercise?: string | null;
  set?: number | null;
  sets?: number | null;
  reps?: number | null;
  target?: number | null;
  lastScore?: number | null;
  lowConfidence?: boolean;
  restEndsAtMs?: number | null;
  counting?: boolean | null;
  seen?: { ok: boolean; hint: string } | null;
  plan?: Plan | null;
}

export type Answer = { say: string } | { look: 'battery' };

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const list = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

export const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const open = (plan: Plan) => plan.exercises.filter((e) => e.status === 'pending' || e.status === 'active');

function current(facts: Facts): PlanExercise | null {
  const plan = facts.plan;
  if (!plan) return null;
  return plan.exercises.find((e) => e.name === facts.exercise) ?? open(plan)[0] ?? null;
}

function mentioned(text: string, plan: Plan): PlanExercise | null {
  const heard = tokens(text).join(' ');
  return plan.exercises.find((e) => heard.includes(tokens(e.name).join(' '))) ?? null;
}

function howTo(e: PlanExercise): string {
  const therapist = e.therapist ? ` Your therapist adds: ${e.therapist}` : '';
  return `${e.name}. ${e.instructions}${therapist}`;
}

const inSet = (f: Facts) => typeof f.reps === 'number' && typeof f.target === 'number' && typeof f.set === 'number' && typeof f.sets === 'number';
const resting = (f: Facts) => f.restEndsAtMs !== undefined;

function left(f: Facts, plan: Plan, nowMs: number): string {
  const after = open(plan).filter((e) => e.name !== current(f)?.name).length;
  const more = after > 0 ? ` After this exercise, ${after === 1 ? '1 exercise is' : `${after} exercises are`} left.` : ' This is your last exercise.';
  if (resting(f) && inSet(f)) return `${restText(f, nowMs)} Then set ${f.set} of ${f.sets}.${more}`;
  if (inSet(f) && f.screen === 'exercise in progress') {
    const reps = Math.max(0, f.target! - f.reps!);
    const sets = Math.max(0, f.sets! - f.set!);
    const now = reps > 0 ? `${plural(reps, 'repetition')} left in set ${f.set} of ${f.sets}.` : `All repetitions of set ${f.set} are counted. Say done.`;
    return `${now}${sets > 0 ? ` ${plural(sets, 'more set')} after that.` : ''}${more}`;
  }
  return exercisesLeft(plan);
}

function exercisesLeft(plan: Plan): string {
  const names = open(plan).map((e) => e.name);
  if (names.length === 0) return 'You have finished every exercise for today. Well done!';
  return `${plural(names.length, 'exercise')} left today: ${list(names)}.`;
}

function restText(f: Facts, nowMs: number): string {
  if (f.restEndsAtMs === null || f.restEndsAtMs === undefined) return 'Take the time you need. Say ready when you want to go on.';
  return `${plural(Math.max(0, Math.ceil((f.restEndsAtMs - nowMs) / 1000)), 'second')} of rest left.`;
}

function score(f: Facts, plan: Plan): string {
  const say = (value: number, low = false) => `${low ? 'about ' : ''}${Math.round(value)} out of 50. ${low ? "That is a rough estimate, as I couldn't see all of you." : scoreComment(value)}`;
  if (typeof f.lastScore === 'number') return `Your last score was ${say(f.lastScore, f.lowConfidence)}`;
  const scored = plan.exercises.filter((e) => e.score !== null);
  const last = scored[scored.length - 1];
  if (last) return `For ${last.name} your last score was ${say(last.score!)}`;
  return "I don't have a score for you yet today. I score every five repetitions I can see clearly.";
}

function done(plan: Plan): string {
  const finished = plan.exercises.filter((e) => e.status === 'completed').map((e) => e.name);
  const skipped = plan.exercises.filter((e) => e.status === 'skipped').map((e) => e.name);
  if (finished.length + skipped.length === 0) return `You haven't finished an exercise yet today. ${exercisesLeft(plan)}`;
  return `${finished.length > 0 ? `You have done ${list(finished)}.` : ''}${skipped.length > 0 ? ` You skipped ${list(skipped)}.` : ''} ${exercisesLeft(plan)}`.trim();
}

function next(f: Facts, plan: Plan): string {
  const now = current(f);
  if (resting(f) && inSet(f)) return `After the rest comes set ${f.set} of ${f.sets} of ${now?.name ?? 'this exercise'}.`;
  const started = f.screen !== 'session plan' && f.screen !== 'exercise result' && now !== null;
  const after = open(plan).filter((e) => !started || e.name !== now!.name)[0];
  if (!after) return started ? `This is your last exercise for today.` : 'Nothing is left for today. Well done!';
  return `Next is ${after.name}: ${plural(after.sets, 'set')} of ${plural(after.reps, 'repetition')}.`;
}

function seen(f: Facts): string {
  if (!f.seen) return "I'm not checking the camera right now. I look when you get ready for an exercise and while you move.";
  return f.seen.ok ? 'Yes, I can see your whole body.' : `Not completely. ${f.seen.hint}`;
}

function doing(f: Facts): string {
  if (f.screen === 'exercise in progress' && f.counting === true) return "I'm watching you and counting your repetitions.";
  if (f.screen === 'exercise in progress' && f.counting === false) return "I can't count right now, because I can't see you well. Please step into view. You can still say done when you finish.";
  if (resting(f)) return "I'm waiting while you rest.";
  if (f.status) return f.status;
  if (f.screen === 'MIRA is coming to the patient') return "I'm getting ready for your session.";
  return "I'm ready to help you with your exercises.";
}

const HELP =
  'You can ask me how to do the exercise, how many are left, what comes next, how your last score was, or if I can see you. You can also say pause, more rest, show the video, read the instructions, skip, or done.';

interface Rule {
  test: RegExp;
  named?: boolean;
  session?: boolean;
  answer: (f: Facts, plan: Plan, text: string, nowMs: number) => string | Answer;
}

const RULES: Rule[] = [
  { test: /\bwhy (do|should|must|am|are) (i|we) (need|have|do|doing|supposed|must)?\b.*\b(exercise|exercises|this|it|these)\b|\bwhat is (this|it) (good )?for\b/, session: true, answer: (f) => `Your therapist chose ${current(f)?.name ?? 'these exercises'} for you. They can explain best how it helps you.` },
  { test: /\b(best|highest|lowest|worst)\b.*\bscore\b|\bscores\b/, session: true, answer: (_f, p) => { const s = p.exercises.filter((e) => e.score !== null); return s.length > 0 ? `Your last scores today: ${list(s.map((e) => `${e.name} ${Math.round(e.score!)} out of 50`))}.` : "I don't have a score for you yet today."; } },
  { test: /\b(battery|batteries|charged|charge)\b/, answer: () => ({ look: 'battery' }) },
  { test: /\b(can|do|could) you see me\b|\bam i (visible|in (the )?(view|frame|picture|camera))\b|\bis the camera (on|working)\b/, answer: seen },
  { test: /\b(are you counting|what are you doing|why (are|did)n?'?t? you (not )?count|you('re| are) not counting)\b/, answer: doing },
  { test: /\bwhat can (you|i) (do|say|ask)\b|\bhow can you help\b|\bhelp me\b|^help$/, named: true, answer: () => HELP },
  { test: /\bwhat time is it\b|\bwhat's the time\b/, named: true, answer: (_f, _p, _t, now) => `It is ${new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.` },
  { test: /\bwhat('s| is) my name\b|\bdo you know (my name|me|who i am)\b|\bwho am i\b/, session: true, answer: (_f, p) => (p.firstName ? `You are ${p.firstName}. Nice to exercise with you!` : "I don't have your name.") },
  { test: /\bhow long (have (we|i)|has it)\b/, session: true, answer: (_f, p, _t, now) => (p.startedAtMs === null ? "I don't know when we started." : `We started ${plural(Math.max(0, Math.round((now - p.startedAtMs) / 60_000)), 'minute')} ago.`) },
  { test: /\bmy (last )?score\b|\bscore (so far|did i)\b|\bwhat did i score\b|\bhow (did i do|am i doing|was that|was my|well did i|well am i)\b/, session: true, answer: score },
  { test: /\b(therapist|physiotherapist|doctor)\b.*\b(say|said|says|want|wants|advice|instructions?|wrote|tell|told)\b/, session: true, answer: (f) => { const e = current(f); return e?.therapist ? `For ${e.name}, your therapist says: ${e.therapist}` : 'Your therapist left no extra instructions for this exercise.'; } },
  { test: /\bhow (long|much) (is|was|will)?.*\brest\b|\brest (time|left)\b|\bhow long (can|do|should) i rest\b|\bis (the )?rest over\b/, session: true, answer: (f, _p, _t, now) => { if (resting(f)) return restText(f, now); const e = current(f); return e && e.restSeconds > 0 ? `You rest ${plural(e.restSeconds, 'second')} between sets.` : 'No rest time is planned for this exercise, but you can say pause at any time.'; } },
  { test: /\bwhat (have|did) i (do|done|finish|finished|complete|completed)\b|\bwhich (exercises )?(have|did) i (do|done|finish)/, session: true, answer: (_f, p) => done(p) },
  { test: /\bhow many (exercises|more exercises)\b|\bexercises (are )?(left|remaining|today)\b|\bwhat are (my|the|today's) exercises\b|\bmy (exercise )?plan\b/, session: true, answer: (_f, p) => exercisesLeft(p) },
  { test: /\bhow many (have i done|did i do|so far)\b|\bwhat (number|rep|repetition) am i (on|at)\b|\b(which|what) set\b|\bhow many (sets|reps|repetitions) have i\b/, session: true, answer: (f, p) => (inSet(f) && f.screen === 'exercise in progress' ? `You have done ${f.reps} of ${f.target} in set ${f.set} of ${f.sets}.` : done(p)) },
  { test: /\bhow (many|much)( more)?( \w+)? (is |are )?(left|remaining|to go)\b|\bhow many more\b|\bwhat('s| is) left\b|\balmost (done|finished)\b/, session: true, answer: (f, p, _t, now) => left(f, p, now) },
  { test: /\bhow many (sets|times|reps|repetitions)\b/, session: true, answer: (f) => { const e = current(f); return e ? `${e.name}: ${plural(e.sets, 'set')} of ${plural(e.reps, 'repetition')}.` : 'There is no exercise open now.'; } },
  { test: /\bwhat('s| is| comes| do (we|i) do)? ?(the )?(next|after)\b|\bnext exercise (is )?what\b|\bwhich (exercise|one) is next\b/, session: true, answer: next },
  { test: /\bhow (do|should|can|would) (i|we|you) (do|perform|make|move|start|lift|bend|turn|rotate|squat|tilt)\b|\bhow (does|is) (it|this|the exercise)\b.*\b(work|done)\b|\bhow to do\b|\b(don't|do not) (know|understand|get) (how|it|this|the exercise|what to do)\b|\bwhat (do|should|am) i (supposed to )?do\b|\bexplain (it|this|the exercise)\b/, session: true, answer: (f, p, t) => { const e = mentioned(t, p) ?? current(f); return e ? howTo(e) : 'Nothing is left for today. Well done!'; } },
  { test: /\b(what|which) exercise\b|\bwhat am i doing\b|\bwhat is this (exercise|one)\b|\bwhat are we doing\b/, session: true, answer: (f) => { const e = current(f); return e ? `This is ${e.name}: ${plural(e.sets, 'set')} of ${plural(e.reps, 'repetition')}.` : 'There is no exercise open now.'; } },
];

const MAX_UNNAMED_WORDS = 14;

export function answerQuestion(text: string, facts: Facts, named: boolean, nowMs = Date.now()): Answer | null {
  const heard = plain(text);
  const plan = facts.plan ?? null;
  if (!named && (!plan || heard.split(' ').length > MAX_UNNAMED_WORDS)) return null;
  const rule = RULES.find((r) => r.test.test(heard) && (named || !r.named));
  if (!rule) return null;
  if (rule.session && !plan) return named ? { say: facts.status ?? 'No session is open right now. Start one and I can tell you more.' } : null;
  const answer = rule.answer(facts, plan ?? { firstName: null, startedAtMs: null, exercises: [] }, heard, nowMs);
  return typeof answer === 'string' ? { say: answer } : answer;
}

const MAX_FACTS = 700;

export function factsText(facts: Facts, nowMs = Date.now()): string | null {
  const plan = facts.plan;
  if (!plan) return null;
  const word = { pending: 'to do', active: 'now', completed: 'done', skipped: 'skipped' } as const;
  const now = current(facts);
  const lines = [
    plan.firstName ? `Patient's first name: ${plan.firstName}.` : '',
    `Today's exercises: ${plan.exercises.map((e) => `${e.name} ${e.sets}x${e.reps} (${word[e.status]}${e.score === null ? '' : `, score ${Math.round(e.score)}/50`})`).join('; ')}.`,
    resting(facts) ? restText(facts, nowMs) : '',
    now ? `How to do ${now.name}: ${now.instructions}` : '',
    now?.therapist ? `Therapist's instruction: ${now.therapist}` : '',
  ];
  return lines.filter(Boolean).join(' ').slice(0, MAX_FACTS);
}

const UNWELL =
  /\b(chest|heart|knee|back|arm|leg|shoulder|head|neck|hip|it|this|that|something) (really |still |is |starts? to |started |feels? )*(hurts?|hurting|aches?|aching|numb|sore)\b|\bi('m| am| have| feel| got| can't| cannot| need| fell| pulled)\b.{0,20}\b(pain|dizzy|faint|sick|numb|breathe|hurt|tired|exhausted|lightheaded|light headed|cramp)\b|\b(need|take|have) (a |some )?(break|rest)\b|\b(chest|back|knee|shoulder) pain\b|\bi('m| am) (hurt|falling)\b|\btoo (hard|tired)\b|\bi fell\b|\bcan't breathe\b/;
const FINE = /\b(no|not|isn't|doesn't|don't|without|never|stopped)\b.{0,16}\b(pain|hurt|hurts|hurting|tired|dizzy|sick|sore|numb|hard)\b|\bthan i('m| am)\b/;

export function soundsUnwell(text: string): boolean {
  const heard = plain(text);
  return UNWELL.test(heard) && !FINE.test(heard);
}

export function batteryText(ups: readonly { label: string; socPercent: number | null; charging: boolean; ok: boolean }[] | null): string {
  const known = (ups ?? []).filter((u) => u.ok && u.socPercent !== null);
  if (known.length === 0) return "I can't read my batteries right now.";
  return `${known.map((u) => `${u.label} battery: ${Math.round(u.socPercent!)} percent${u.charging ? ', charging' : ''}`).join('. ')}.`;
}
