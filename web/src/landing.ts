import './fonts.ts';
import './style.css';
import { getAddress, toHex } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import { LOCK, narrow, openCanal, still } from './canal.ts';
import { el, wireCopyButtons, wireHeader } from './dom.ts';
import { startGate } from './gate.ts';
import { gsap, redact, ScrollTrigger, startSmoothScroll } from './motion.ts';
import type { Canal, CanalOptions, Spot } from './scene.ts';
import { canRead, type Field, type Viewer } from './viewers.ts';

const randomHex = (bytes: number): `0x${string}` => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

// The example is a real memo and its real hash, written when the page opens.
const owner = getAddress(randomHex(20));
const memo = buildMemo({ itemId: 1, recipient: owner, nonce: randomHex(8).slice(2) });

// ---- first screen: one payment, start to finish
const VALUES: Partial<Record<Field, string>> = { from: 'you', amount: '0.001 ZEC', owner: `${owner.slice(0, 4)}…${owner.slice(-4)}` };
const TRIP_END = 2;
const HANDED_OVER = 1.72;
const names = [...document.querySelectorAll<HTMLElement>('#names > *')];
const tag = (spot: Spot): HTMLElement | undefined => names.find((name) => name.dataset.at === spot);
const slider = el<HTMLInputElement>('gate');
const button = el<HTMLButtonElement>('work');
const trip = { at: 0 };
let viewer: Viewer = 'buyer';
let hero: Canal | null = null;
let running: gsap.core.Tween | null = null;

function showReaders(): void {
  for (const cell of document.querySelectorAll<HTMLElement>('#sight td[data-field]')) {
    const field = cell.dataset.field as Field;
    const reader = cell.dataset.who as Viewer;
    const waiting = field === 'owner' && trip.at < HANDED_OVER;
    const hidden = !canRead(field, reader);
    const text = waiting ? 'not yet' : hidden ? 'Hidden' : (VALUES[field] ?? '');
    cell.classList.toggle('now', reader === viewer);
    if (cell.textContent === text) continue;
    cell.textContent = text;
    cell.classList.toggle('shut', hidden);
    redact(cell, hidden);
  }
  if (!hero) return;
  hero.state.viewer = viewer;
  gsap.to(hero.state, { cover: viewer === 'public' ? 1 : 0, duration: still ? 0 : 0.7, ease: 'power2.inOut', overwrite: true });
}

function storyAt(at: number): string {
  if (at < 0.03) return 'You have ZEC. The shop sells event passes';
  if (at < 0.98) return 'You pay on Zcash. The payment is encrypted';
  if (at < 1.4) return 'The merchant checks it and keeps the ZEC';
  if (at < 1.8) return 'The shop contract hands over your day pass';
  return 'BNB Chain shows the pass, not who paid';
}

function show(text: string, element: HTMLElement | undefined): void {
  if (element && element.textContent !== text) element.textContent = text;
}

function sail(at: number): void {
  trip.at = at;
  if (hero) hero.state.travel = at;
  slider.value = String(Math.round(at * 100));
  slider.setAttribute('aria-valuetext', storyAt(at));
  show(storyAt(at), el('where'));
  const paused = at > 0.03 ? 'Continue' : 'Watch a payment';
  show(at >= TRIP_END ? 'Watch again' : running?.isActive() ? 'Pause' : paused, el('work-label'));
  show(at > 1.3 ? 'Merchant is paid' : 'You pay 0.001 ZEC', tag('payment'));
  tag('pass')?.toggleAttribute('hidden', at < HANDED_OVER);
  tag('merchant')?.toggleAttribute('hidden', at > 1.3);
  showReaders();
}

function placeNames(canal: Canal): void {
  const width = canal.width();
  for (const name of names) {
    if (name.hidden) continue;
    const { x, y } = canal.locate(name.dataset.at as Spot);
    const half = name.offsetWidth / 2;
    const left = Math.min(Math.max(x - half, 8), width - 2 * half - 8);
    name.style.transform = `translate(${left}px, ${y}px)`;
    name.style.visibility = x > -40 && x < width + 40 ? 'visible' : 'hidden';
  }
}

function startHero(): void {
  button.addEventListener('click', () => {
    if (running?.isActive()) {
      running.pause();
      running = null;
      sail(trip.at);
      return;
    }
    if (trip.at >= TRIP_END) sail(0);
    if (still) {
      sail(TRIP_END);
      return;
    }
    running = gsap.to(trip, { at: TRIP_END, duration: (TRIP_END - trip.at) * 4.6, ease: 'sine.inOut', onUpdate: () => sail(trip.at) });
  });
  slider.addEventListener('input', () => {
    running?.kill();
    running = null;
    sail(Number(slider.value) / 100);
  });
  el('sight').addEventListener('change', (event) => {
    viewer = (event.target as HTMLInputElement).value as Viewer;
    showReaders();
  });
  sail(0);
  const canvas = el<HTMLCanvasElement>('hero');
  const panel = el('panel');
  const measure = () => {
    const { width, height } = canvas.getBoundingClientRect();
    const covered = narrow.matches ? 0 : panel.offsetHeight;
    const reach = narrow.matches ? 23 : Math.max(27, (height < 520 ? 20.5 : 17.4) * (width / (height - 0.55 * covered)));
    return { width, height, ground: height - covered, reach, yaw: -0.16, pitch: 0.17 };
  };
  void openCanal(canvas, LOCK, measure, placeNames).then((canal) => {
    hero = canal;
    if (canal) {
      el('names').hidden = false;
      new ResizeObserver(() => canal.resize(measure())).observe(panel);
    }
    sail(trip.at);
  });
}

// ---- the same trip, one step at a time
const FLIGHT: CanalOptions = {
  pounds: [
    { x0: -20, x1: -11, hi: 5.4, lo: 5.4, bed: 3.4, clear: [0, 0] },
    { x0: -11, x1: -1.6, hi: 5.4, lo: 3.5, bed: 1.6, clear: [0, 0] },
    { x0: -1.6, x1: 7.8, hi: 3.5, lo: 1.6, bed: -0.3, clear: [0, 0.6] },
    { x0: 7.8, x1: 18, hi: 1.6, lo: 1.6, bed: -0.3, clear: [1, 1] },
  ],
  style: { keeperAt: 1, landAt: 1.98, trees: 0.6 },
};

function startSteps(): void {
  el('step-memo').textContent = memo;
  el('step-ref').textContent = orderRef(memo);
  const steps = [...el('steps').children] as HTMLElement[];
  const canvas = el<HTMLCanvasElement>('flight');
  let flight: Canal | null = null;
  const pace = { at: 0 };
  let current = -1;

  const go = (next: number): void => {
    if (next === current) return;
    const forward = next > current;
    current = next;
    steps.forEach((step, i) => step.classList.toggle('here', i === next));
    const step = steps[next];
    if (step) gsap.fromTo(step.children, { yPercent: forward ? 60 : -40 }, { yPercent: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05 });
  };
  const follow = (): void => {
    const { at } = pace;
    go(at < 0.35 ? 0 : at < 1.45 ? 1 : at < 2.4 ? 2 : 3);
    if (!flight) return;
    const clamp = gsap.utils.clamp(0, 1);
    flight.state.travel = at;
    flight.state.cover = clamp((at - 0.25) / 0.3) * (1 - clamp((at - 1.75) / 0.2));
    flight.state.viewer = at > 1.5 && at < 2.5 ? 'merchant' : at > 2.6 ? 'public' : 'buyer';
  };

  if (!still) {
    document.documentElement.classList.add('sails');
    const line = gsap.timeline({ defaults: { ease: 'none' }, onUpdate: follow });
    line.to(pace, { at: 0, duration: 0.25 }).to(pace, { at: 1, duration: 1 }).to(pace, { at: 1, duration: 0.25 });
    line.to(pace, { at: 2, duration: 1 }).to(pace, { at: 2, duration: 0.2 }).to(pace, { at: 3, duration: 1.1 }).to(pace, { at: 3, duration: 0.3 });
    ScrollTrigger.create({ trigger: '.flight', start: 'top top', end: 'bottom bottom', scrub: 0.6, animation: line });
    go(0);
  }

  const measure = () => {
    const { width, height } = canvas.getBoundingClientRect();
    const covered = still ? 0 : Math.max(...steps.map((step) => step.offsetHeight));
    return { width, height, ground: height - covered, reach: narrow.matches ? 12 : 21, close: true, yaw: -0.24, pitch: 0.19 };
  };
  // Below the fold, so it is only built when the reader gets close.
  const near = new IntersectionObserver((changes) => {
    if (!changes.some((change) => change.isIntersecting)) return;
    near.disconnect();
    void openCanal(canvas, FLIGHT, measure).then((canal) => {
      flight = canal;
      if (still && canal) Object.assign(canal.state, { travel: 3, viewer: 'public' });
      else follow();
    });
  }, { rootMargin: '60%' });
  near.observe(canvas);
}

wireHeader();
startSmoothScroll();
startHero();
startSteps();
startGate();
wireCopyButtons(el('copy-status'));
if (!still) {
  gsap.from('.signs li', { rotation: (i: number) => (i % 2 ? 34 : -34), duration: 1.4, stagger: 0.12, ease: 'elastic.out(1, 0.45)', scrollTrigger: { trigger: '.signs ul', start: 'top 80%' } });
}
