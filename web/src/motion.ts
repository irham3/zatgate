import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { animate, inView, stagger } from 'motion';
import { all, el, write } from './dom.ts';

gsap.registerPlugin(ScrollTrigger);

export const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = [0.2, 0.75, 0.2, 1] as const;

/** Returns null when the visitor asked for less motion; the page then scrolls natively. */
export function startSmoothScroll(): Lenis | null {
  if (still) return null;
  const lenis = new Lenis({ autoRaf: false, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

// ---- one switch for everything that keeps moving by itself
type Listener = (paused: boolean) => void;
const listeners: Listener[] = [];
let paused = still;

export const isPaused = (): boolean => paused;

/** Calls back now, and again whenever the visitor pauses or plays the page. */
export function onPause(listener: Listener): void {
  listeners.push(listener);
  listener(paused);
}

export function setPaused(next: boolean): void {
  paused = next;
  el('pause').setAttribute('aria-pressed', String(next));
  el('pause-label').textContent = next ? 'Play motion' : 'Pause motion';
  for (const listener of listeners) listener(next);
}

export function wirePause(): void {
  const button = el<HTMLButtonElement>('pause');
  button.hidden = still;
  button.addEventListener('click', () => setPaused(!paused));
}

// ---- small changes that are always animated
/** Swaps a line of text, and lets the new one rise in. */
export function say(element: HTMLElement, text: string): void {
  if (write(element, text) && !still) animate(element, { opacity: [0, 1], y: [7, 0] }, { duration: 0.28, ease: EASE });
}

/** Opens or closes a block by its height. A closed block is hidden from the keyboard and from screen readers too. */
export function fold(element: HTMLElement, open: boolean): void {
  if ((element.dataset.open === 'true') === open) return;
  element.dataset.open = String(open);
  if (open) element.hidden = false;
  const settle = (): void => {
    if (element.dataset.open === 'false') element.hidden = true;
  };
  if (still) settle();
  else void animate(element, { height: open ? [0, 'auto'] : 0, opacity: open ? [0, 1] : 0 }, { duration: 0.26, ease: EASE }).then(settle);
}

/** Shows the problem under its field, or takes it away when `text` is empty. */
export function fieldError(input: HTMLInputElement, box: HTMLElement, text: string): void {
  input.setAttribute('aria-invalid', String(Boolean(text)));
  if (text) box.textContent = text;
  fold(box, Boolean(text));
}

/** The opening of the first screen, then each block as it is first reached. */
export function startEntrances(blocks: string): void {
  if (still) return;
  animate('.head h1, .head p', { opacity: [0, 1], y: [22, 0] }, { duration: 0.6, delay: stagger(0.07), ease: EASE });
  animate('.bench .win', { opacity: [0, 1], y: [46, 0] }, { duration: 0.7, delay: stagger(0.1, { startDelay: 0.12 }), ease: EASE });
  for (const block of all(blocks)) {
    block.style.opacity = '0';
    inView(block, () => void animate(block, { opacity: [0, 1], y: [30, 0] }, { duration: 0.6, ease: EASE }), { amount: 0.15 });
  }
}

export { animate, gsap, ScrollTrigger, stagger };
