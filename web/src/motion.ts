import gsap from 'gsap';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { animate } from 'motion';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

export function startSmoothScroll(): void {
  if (!reduced.matches) new Lenis({ autoRaf: true });
}

export function reveal(element: HTMLElement): void {
  element.hidden = false;
  if (!reduced.matches) animate(element, { opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0px)'] }, { duration: 0.24, ease: 'easeOut' });
}

/** The one rich moment: the ticket gets stamped when the mint appears on chain. */
export function stamp(element: HTMLElement): void {
  element.hidden = false;
  if (!reduced.matches) gsap.from(element, { scale: 1.8, rotation: -24, opacity: 0, duration: 0.45, ease: 'power3.in' });
}
