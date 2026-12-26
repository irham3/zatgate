import { still } from './motion.ts';

/** The films run from 0 to 4, one unit for each step of the payment. */
export const END = 4;
const SECONDS = 159 / 24;
const LOAD_LIMIT = 5000;

export interface Film {
  /** Shows the sharp picture made for this moment. */
  rest: (t: number) => void;
  /** Plays one stretch, then rests on its last picture. Resolves to false when something newer took over. */
  play: (from: number, to: number, tick?: (t: number) => void) => Promise<boolean>;
  load: () => void;
}

const wait = (ms: number): Promise<never> => new Promise((_, reject) => window.setTimeout(() => reject(new Error('The film is too slow')), ms));

/** Fetches the whole film first, so seeking works on hosts that serve no byte ranges. */
async function fetchFilm(video: HTMLVideoElement, url: string): Promise<void> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`The film answered ${response.status}`);
  const ready = new Promise((resolve, reject) => {
    video.addEventListener('loadeddata', resolve, { once: true });
    video.addEventListener('error', () => reject(new Error('The film does not play here')), { once: true });
  });
  video.preload = 'auto';
  video.src = URL.createObjectURL(await response.blob());
  await ready;
}

async function start(video: HTMLVideoElement, from: number): Promise<void> {
  const seconds = (from / END) * SECONDS;
  if (Math.abs(video.currentTime - seconds) > 0.08) {
    const arrived = new Promise((resolve) => video.addEventListener('seeked', resolve, { once: true }));
    video.currentTime = seconds;
    await arrived;
  }
  await video.play();
}

/** A rendered film of the lock with a still for every place it stops at. Without the film, the stills carry the story. */
export function openFilm(root: HTMLElement, url: string): Film {
  const video = root.querySelector('video');
  const stills = [...root.querySelectorAll('img')];
  let turn = 0;
  let loading: Promise<void> | null = null;

  const ready = (from: HTMLVideoElement): Promise<void> => {
    loading ??= fetchFilm(from, url).catch((error: unknown) => {
      loading = null;
      throw error;
    });
    return loading;
  };

  const show = (shown: Element | null | undefined): void => {
    for (const layer of root.children) layer.classList.toggle('on', layer === shown);
  };
  const rest = (t: number): void => {
    turn++;
    video?.pause();
    show(stills.find((image) => Number(image.dataset.t) === t));
  };
  const follow = (mine: number, to: number, tick?: (t: number) => void): Promise<boolean> =>
    new Promise((resolve) => {
      const frame = (): void => {
        if (mine !== turn || !video) {
          resolve(false);
          return;
        }
        const t = (video.currentTime / SECONDS) * END;
        if (t < to - 0.02 && !video.ended) {
          tick?.(t);
          requestAnimationFrame(frame);
          return;
        }
        rest(to);
        tick?.(to);
        resolve(true);
      };
      frame();
    });

  return {
    rest,
    load: () => {
      if (video && !still) void ready(video).catch(() => undefined);
    },
    play: async (from, to, tick) => {
      const mine = ++turn;
      try {
        if (!video || still) throw new Error('Stills only');
        video.pause();
        await Promise.race([ready(video).then(() => start(video, from)), wait(LOAD_LIMIT)]);
      } catch {
        if (mine !== turn) return false;
        rest(to);
        tick?.(to);
        return true;
      }
      if (mine !== turn) return false;
      show(video);
      return follow(mine, to, tick);
    },
  };
}
