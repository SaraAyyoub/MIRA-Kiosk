export const STEP_MIN_MS = 5000;
export const STEP_MS_PER_CHARACTER = 90;
export const STEP_MAX_CHARACTERS = 85;

export function stepDurationMs(text: string): number {
  return Math.max(STEP_MIN_MS, text.length * STEP_MS_PER_CHARACTER);
}

export function largeSteps(steps: readonly string[], limit = STEP_MAX_CHARACTERS): string[] {
  return steps.flatMap((step) => {
    const parts: string[] = [];
    let line = '';
    for (const word of step.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > limit) {
        parts.push(`${line} …`);
        line = `… ${word}`;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    return line ? [...parts, line] : parts;
  });
}
