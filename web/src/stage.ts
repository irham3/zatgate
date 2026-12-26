import type { Lock, LockOptions, View } from './lock/lock.ts';
import { onPause } from './motion.ts';

/**
 * Loads the 3D lock once its font is in, and plays it until the page is paused.
 * Resolves to null when WebGL is missing; the page then keeps its still picture.
 */
export async function openLock(canvas: HTMLCanvasElement, options: LockOptions): Promise<Lock | null> {
  try {
    const [{ createLock }] = await Promise.all([import('./lock/lock.ts'), document.fonts.load('700 40px "Radio Canada Big Variable"')]);
    const lock = createLock(canvas, options);
    canvas.classList.add('drawn');
    onPause((paused) => lock.play(!paused));
    return lock;
  } catch {
    return null;
  }
}

/** Frames the lock inside the empty column the page leaves for it. */
function gapView(canvas: HTMLElement, gap: HTMLElement, width: number, height: number): View {
  if (width < 700) return { px: width / 2, py: height * 0.48, unit: width / 12.8, pitch: 66, x: 0.1, z: -0.5 };
  const from = canvas.getBoundingClientRect();
  const to = gap.getBoundingClientRect();
  const left = to.left - from.left;
  if (innerHeight <= 560) return { px: left + to.width * 0.86, py: to.top - from.top + to.height * 0.7, unit: 29, pitch: 64, x: 0, z: 0 };
  return { px: left + to.width / 2, py: to.top - from.top + to.height * 0.53, unit: Math.max(43, Math.min(62, to.width / 7)), pitch: 66, x: 0, z: 0 };
}

/** The lock behind the first screen. On a phone it is a strip as tall as the gap. */
export function openHeroLock(canvas: HTMLCanvasElement, gap: HTMLElement): Promise<Lock | null> {
  const strip = (): void => {
    const top = canvas.parentElement?.getBoundingClientRect().top ?? 0;
    const { top: gapTop, height } = gap.getBoundingClientRect();
    canvas.style.setProperty('--strip-top', `${gapTop - top}px`);
    canvas.style.setProperty('--strip-height', `${height}px`);
  };
  strip();
  const resized = new ResizeObserver(strip);
  resized.observe(document.body);
  resized.observe(gap);
  return openLock(canvas, { view: (width, height) => gapView(canvas, gap, width, height), start: -3.5, end: innerHeight <= 560 ? 0.9 : 1.95 });
}
