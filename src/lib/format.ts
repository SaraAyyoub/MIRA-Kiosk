import type { KioskSessionExercise } from '../types';

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function dose(exercise: KioskSessionExercise): string {
  const base = `${plural(exercise.prescribedSets, 'set', 'sets')} × ${plural(exercise.prescribedRepetitions, 'repetition', 'repetitions')}`;
  return exercise.prescribedRestSeconds > 0 ? `${base} · ${exercise.prescribedRestSeconds} s rest` : base;
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function formatLongDate(date: Date): string {
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-GB', options);
  return `${part({ weekday: 'short' })}, ${part({ day: 'numeric' })} ${part({ month: 'short' })} ${part({ year: 'numeric' })}`;
}

export function exerciseTitle(exercise: Pick<KioskSessionExercise, 'name' | 'sequenceNumber'>): string {
  return exercise.name.trim() || `Exercise ${exercise.sequenceNumber}`;
}
