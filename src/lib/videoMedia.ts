export const EXERCISE_CODES = ['E1', 'E2', 'E3', 'E4', 'E5'] as const;
export type ExerciseCode = (typeof EXERCISE_CODES)[number];

export interface VideoSource {
  src: string;
  type: 'video/webm' | 'video/mp4';
}

export interface ExerciseVideo {
  sources: VideoSource[];
  captions: string | null;
}

export type DemoMedia =
  | { kind: 'video'; video: ExerciseVideo; poster: string | null }
  | { kind: 'image'; src: string }
  | { kind: 'none' };

const SOURCE_TYPES: Record<string, VideoSource['type']> = { webm: 'video/webm', mp4: 'video/mp4' };
const SOURCE_ORDER: VideoSource['type'][] = ['video/webm', 'video/mp4'];
const FILE_PATTERN = /(?:^|\/)(?:e|ex)([1-5])\.(webm|mp4|vtt)$/i;

function isAliasName(path: string): boolean {
  return /(?:^|\/)ex[1-5]\.[a-z0-9]+$/i.test(path);
}

export function normalizeCode(code: string): ExerciseCode | null {
  const upper = code.trim().toUpperCase();
  return (EXERCISE_CODES as readonly string[]).includes(upper) ? (upper as ExerciseCode) : null;
}

export function buildVideoIndex(modules: Record<string, string>): Partial<Record<ExerciseCode, ExerciseVideo>> {
  const found: Partial<Record<ExerciseCode, { sources: VideoSource[]; captions: string | null }>> = {};
  const entries = Object.entries(modules).sort(([a], [b]) => Number(isAliasName(a)) - Number(isAliasName(b)) || a.localeCompare(b));
  for (const [path, url] of entries) {
    const match = FILE_PATTERN.exec(path);
    if (!match || !url) continue;
    const code = normalizeCode(`E${match[1] ?? ''}`);
    const extension = (match[2] ?? '').toLowerCase();
    if (!code) continue;
    const entry = (found[code] ??= { sources: [], captions: null });
    if (extension === 'vtt') {
      entry.captions ??= url;
    } else {
      const type = SOURCE_TYPES[extension];
      if (type && !entry.sources.some((source) => source.type === type)) entry.sources.push({ src: url, type });
    }
  }

  const index: Partial<Record<ExerciseCode, ExerciseVideo>> = {};
  for (const code of EXERCISE_CODES) {
    const entry = found[code];
    if (!entry || entry.sources.length === 0) continue;
    entry.sources.sort((a, b) => SOURCE_ORDER.indexOf(a.type) - SOURCE_ORDER.indexOf(b.type));
    index[code] = { sources: entry.sources, captions: entry.captions };
  }
  return index;
}

export function resolveDemoMedia(
  code: string,
  videos: Partial<Record<ExerciseCode, ExerciseVideo>>,
  imageFor: (code: string) => string | null,
): DemoMedia {
  const normalized = normalizeCode(code);
  const image = imageFor(code);
  const video = normalized ? videos[normalized] : undefined;
  if (video) return { kind: 'video', video, poster: image };
  if (image) return { kind: 'image', src: image };
  return { kind: 'none' };
}

export function instructionSteps(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+(?=\S)/)
    .map((step) => step.trim())
    .filter((step) => step.length > 0);
}
