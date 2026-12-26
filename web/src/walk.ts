import type Lenis from 'lenis';
import { all, el } from './dom.ts';
import { openFilm } from './film.ts';
import filmUrl from './lock-film/walk.mp4';
import { animate, EASE, ScrollTrigger, still } from './motion.ts';

/** Where the film stands when each step begins, and at the very end. */
const MARKS = [0, 0.95, 2.02, 2.7, 4] as const;

const film = openFilm(el('walk-film'), filmUrl);
const steps = all('#steps li');
const cards = all('#cards article');
let trip: ScrollTrigger | undefined;
let current = -1;

function showCard(next: HTMLElement, previous: HTMLElement | undefined): void {
  for (const card of cards) if (card !== next && card !== previous) card.style.visibility = 'hidden';
  if (previous) {
    void animate(previous, { opacity: 0, y: -14 }, { duration: still ? 0 : 0.2 }).then(() => {
      if (cards[current] !== previous) previous.style.visibility = 'hidden';
    });
  }
  next.style.visibility = 'visible';
  animate(next, { opacity: [0, 1], y: [26, 0] }, { duration: still ? 0 : 0.42, ease: EASE });
}

function show(index: number): void {
  const card = cards[index];
  if (index === current || !card) return;
  const previous = cards[current];
  current = index;
  steps.forEach((step, i) => {
    step.classList.toggle('on', i === index);
    step.querySelector('button')?.setAttribute('aria-current', i === index ? 'step' : 'false');
  });
  showCard(card, previous);
}

function run(index: number): void {
  if (index === current) return;
  show(index);
  void film.play(MARKS[index] ?? 0, MARKS[index + 1] ?? 4);
}

function goTo(index: number, lenis: Lenis | null): void {
  if (trip && lenis) lenis.scrollTo(trip.start + ((index + 0.5) / 4) * (trip.end - trip.start), { duration: 1 });
  else run(index);
}

/** The pinned walk along the lock. Reaching a step plays its stretch of the film once. */
export function startWalk(lenis: Lenis | null): void {
  show(0);
  steps.forEach((step, i) => step.querySelector('button')?.addEventListener('click', () => goTo(i, lenis)));
  if (still) return;
  const header = document.querySelector<HTMLElement>('.top');
  ScrollTrigger.create({ trigger: '#follow', start: 'top 200%', once: true, onEnter: film.load });
  ScrollTrigger.create({ trigger: '#follow', start: 'top 45%', once: true, onEnter: () => void film.play(MARKS[0], MARKS[1]) });
  trip = ScrollTrigger.create({
    trigger: '#follow',
    pin: '#pin',
    start: () => `top ${header?.offsetHeight ?? 0}px`,
    end: '+=240%',
    invalidateOnRefresh: true,
    onUpdate: ({ progress }) => run(Math.min(3, Math.floor(progress * 4))),
  });
}
