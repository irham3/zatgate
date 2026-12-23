import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { animate } from 'motion';
import { still } from './canal.ts';

gsap.registerPlugin(ScrollTrigger);

export function startSmoothScroll(): void {
  if (still) return;
  const lenis = new Lenis({ autoRaf: false, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

export function reveal(element: HTMLElement): void {
  element.hidden = false;
  if (!still) animate(element, { opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0px)'] }, { duration: 0.24, ease: 'easeOut' });
}

/** A shutter is drawn across the line, or the text comes back. */
export function redact(element: HTMLElement, hidden: boolean): void {
  if (still) return;
  if (hidden) animate(element, { clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'] }, { duration: 0.28, ease: 'easeOut' });
  else animate(element, { opacity: [0, 1] }, { duration: 0.2 });
}

export { gsap, ScrollTrigger };
