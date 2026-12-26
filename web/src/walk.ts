import type Lenis from 'lenis';
import { all, el } from './dom.ts';
import type { Lock, View } from './lock/lock.ts';
import { animate, EASE, gsap, ScrollTrigger, still } from './motion.ts';
import { openLock } from './stage.ts';

const steps = all('#steps li');
const cards = all('#cards article');
let lock: Lock | null = null;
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
  el('side-zcash').classList.toggle('on', index < 2);
  el('side-bnb').classList.toggle('on', index > 1);
  showCard(card, previous);
}

/** The camera rides beside the boat, and turns a little as it goes. */
function follow(width: number, height: number, t: number): View {
  const slim = width < 600;
  const arrived = Math.min(1, t / 0.9);
  const leaving = Math.max(0, Math.min(1, t - 3));
  return {
    px: width * 0.5,
    py: height * (slim ? 0.36 : 0.45),
    unit: slim ? width / 8.4 : Math.min(width / 10.4, height / 7.6),
    pitch: 46,
    yaw: -17 + t * 7,
    x: 0.2 - 6.4 * (1 - arrived) + 7.2 * leaving * leaving * (3 - 2 * leaving),
    z: -0.9,
  };
}

function sail(t: number): void {
  if (lock) lock.state.t = t;
  show(Math.min(3, Math.floor(t + 0.02)));
}

function goTo(index: number, lenis: Lenis | null): void {
  if (trip && lenis) {
    lenis.scrollTo(trip.start + ((index + 0.7) / 4) * (trip.end - trip.start), { duration: 1.1 });
    return;
  }
  sail(index + 0.95);
  lock?.draw();
}

/** The pinned walk along the lock, one step per stretch of scroll. */
export function startWalk(lenis: Lenis | null): void {
  show(0);
  steps.forEach((step, i) => step.querySelector('button')?.addEventListener('click', () => goTo(i, lenis)));
  if (still) return;
  const progress = { t: 0 };
  const header = document.querySelector<HTMLElement>('.top');
  trip = gsap.to(progress, {
    t: 4,
    ease: 'none',
    onUpdate: () => sail(progress.t),
    scrollTrigger: { trigger: '#follow', pin: '#pin', start: () => `top ${header?.offsetHeight ?? 0}px`, end: '+=300%', scrub: 0.6, invalidateOnRefresh: true },
  }).scrollTrigger;
}

export async function loadWalk(): Promise<void> {
  lock = await openLock(el<HTMLCanvasElement>('walk'), { view: follow, start: -9, end: 9.5 });
  sail((trip?.progress ?? 0) * 4);
  lock?.draw();
}
