import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { animate } from 'motion';

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

export function startSmoothScroll(): void {
  if (reduced.matches) return;
  const lenis = new Lenis({ autoRaf: false, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

/** The rail fills as you read, and each step lights when the order reaches it. */
export function traceSteps(list: HTMLElement, rail: HTMLElement): void {
  const steps = [...list.querySelectorAll('li')];
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    gsap.fromTo(rail, { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: list, start: 'top 70%', end: 'bottom 70%', scrub: true } });
    for (const step of steps) {
      // Once reached it stays: a toggled class would drop again at the very bottom of the page.
      ScrollTrigger.create({ trigger: step, start: 'top 75%', once: true, onEnter: () => step.classList.add('reached') });
    }
  });
  media.add('(prefers-reduced-motion: reduce)', () => {
    for (const step of steps) step.classList.add('reached');
    return () => steps.forEach((step) => step.classList.remove('reached'));
  });
}

export function reveal(element: HTMLElement): void {
  element.hidden = false;
  if (!reduced.matches) animate(element, { opacity: [0, 1], transform: ['translateY(8px)', 'translateY(0px)'] }, { duration: 0.24, ease: 'easeOut' });
}

/** A redaction bar is drawn across the line, or the text comes back. */
export function redact(element: HTMLElement, hidden: boolean): void {
  if (reduced.matches) return;
  if (hidden) animate(element, { clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'] }, { duration: 0.28, ease: 'easeOut' });
  else animate(element, { opacity: [0, 1] }, { duration: 0.2 });
}

/** The ticket is stamped when the mint appears on chain. */
export function stamp(element: HTMLElement): void {
  element.hidden = false;
  if (!reduced.matches) gsap.from(element, { scale: 1.8, rotation: -24, opacity: 0, duration: 0.45, ease: 'power3.in' });
}
