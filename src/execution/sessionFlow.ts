import type { KioskSessionExercise } from '../types';

export const isOpen = (exercise: KioskSessionExercise): boolean =>
  exercise.status === 'pending' || exercise.status === 'active';

export function currentExercise(exercises: KioskSessionExercise[]): KioskSessionExercise | null {
  return exercises.find(isOpen) ?? null;
}

export function nextStep(exercises: KioskSessionExercise[]): 'next-exercise' | 'complete-session' {
  return exercises.some(isOpen) ? 'next-exercise' : 'complete-session';
}

export function isLastOpen(exercises: KioskSessionExercise[], sequenceNumber: number): boolean {
  return !exercises.some((item) => item.sequenceNumber !== sequenceNumber && isOpen(item));
}

export function afterSkip(exercises: KioskSessionExercise[]): 'prepare' | 'overview' {
  return nextStep(exercises) === 'next-exercise' ? 'prepare' : 'overview';
}

export function withStatus(
  exercises: KioskSessionExercise[],
  sequenceNumber: number,
  status: KioskSessionExercise['status'],
): KioskSessionExercise[] {
  return exercises.map((item) => (item.sequenceNumber === sequenceNumber ? { ...item, status } : item));
}
