import ex1 from '../assets/exercises/ex1.png';
import ex2 from '../assets/exercises/ex2.png';
import ex3 from '../assets/exercises/ex3.png';
import ex4 from '../assets/exercises/ex4.png';
import ex5 from '../assets/exercises/ex5.png';
import { buildVideoIndex, resolveDemoMedia, type DemoMedia } from './videoMedia';

const IMAGES_BY_CODE: Record<string, string> = {
  E1: ex1,
  E2: ex2,
  E3: ex3,
  E4: ex4,
  E5: ex5,
};

export function exerciseImage(code: string): string | null {
  return IMAGES_BY_CODE[code.trim().toUpperCase()] ?? null;
}

const VIDEO_FILES = import.meta.glob<string>('../assets/exercises/video/*.{webm,mp4,vtt,WEBM,MP4,VTT}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const VIDEOS = buildVideoIndex(VIDEO_FILES);

export function exerciseDemoMedia(code: string): DemoMedia {
  return resolveDemoMedia(code, VIDEOS, exerciseImage);
}
