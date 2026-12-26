import { ITEMS } from './config.ts';
import { el } from './dom.ts';
import { animate, EASE, gsap, isPaused, onPause, ScrollTrigger, still } from './motion.ts';
import { randomHex } from './random.ts';

const PRICE = Number(ITEMS[0].plannedZat);
/** One mark on the ruler, and one step of the slider. */
const ZAT_PER_MARK = 10_000;
const PRICE_MARK = PRICE / ZAT_PER_MARK;
const MARKS = 20;
const FLOOR = 566;
const EMPTY = 560;
const FILLED = 430;

const heightOf = (mark: number): number => FLOOR - (mark / MARKS) * 440;
const water = { left: heightOf(6), right: EMPTY, swell: 5, phase: 0, gate: 0, passX: 430, pass: 0 };

const dial = el<HTMLInputElement>('amount');
const again = el<HTMLButtonElement>('again');
let settled: string | null = null;

function shape(parent: Element, name: string, attributes: Record<string, string | number>, text = ''): void {
  const node = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  node.textContent = text;
  parent.append(node);
}

function drawRuler(): void {
  const staff = el('staff');
  shape(staff, 'rect', { x: 74, y: heightOf(MARKS) - 24, width: 88, height: FLOOR - heightOf(MARKS) + 30, rx: 3, fill: '#f6f5f0' });
  for (let mark = 1; mark <= MARKS; mark++) {
    const labelled = mark % 5 === 0;
    shape(staff, 'rect', { x: 74, y: heightOf(mark) - 2, width: labelled ? 28 : 16, height: 4, fill: '#1b2021' });
    if (labelled) shape(staff, 'text', { x: 107, y: heightOf(mark) + 5, 'font-size': 14.5, 'font-weight': 600, fill: '#1b2021' }, (mark / 10_000).toFixed(4));
  }
  el('sill').setAttribute('transform', `translate(0 ${heightOf(PRICE_MARK)})`);
}

function surface(from: number, to: number, level: number, swell: number): string {
  const points: string[] = [];
  for (let x = from; x <= to; x += 12) points.push(`${x} ${(level + Math.sin(x / 38 + water.phase) * swell + Math.sin(x / 17 - water.phase * 1.6) * swell * 0.35).toFixed(1)}`);
  return `M${points.join('L')}`;
}

function drawTank(): void {
  const top = surface(0, 408, water.left, water.swell);
  el('water-line').setAttribute('d', top);
  el('water-left').setAttribute('d', `${top}V600H0Z`);
  el('water-right').setAttribute('d', `${surface(444, 648, water.right, 3)}V600H444Z`);
  el('sluice').setAttribute('transform', `translate(0 ${-water.gate * 300})`);
  el('float').setAttribute('transform', `translate(${water.passX} ${water.right + 7 + Math.sin(water.phase) * 3}) rotate(${Math.sin(water.phase * 0.8) * 2})`);
  el('float').setAttribute('opacity', String(water.pass));
}

function move(to: Partial<typeof water>, duration = 0.8): void {
  gsap.to(water, { ...to, duration: still ? 0 : duration, ease: 'power2.inOut', onUpdate: drawTank, overwrite: 'auto' });
}

function log(who: string, text: string): void {
  const line = document.createElement('p');
  line.append(Object.assign(document.createElement('b'), { textContent: who }), Object.assign(document.createElement('span'), { textContent: text }));
  const lines = el('log');
  lines.append(line);
  while (lines.children.length > 3) lines.firstElementChild?.remove();
  if (!still) animate(line, { opacity: [0, 1], y: [12, 0] }, { duration: 0.3, ease: EASE });
}

function showAmount(): number {
  const mark = Number(dial.value);
  el('paid').textContent = `${(mark / 10_000).toFixed(4).replace(/0$/, '')} TAZ`;
  dial.style.setProperty('--fill', `${((mark - Number(dial.min)) / (Number(dial.max) - Number(dial.min))) * 100}%`);
  return mark;
}

function setAmount(): void {
  settled = null;
  again.disabled = true;
  move({ left: heightOf(showAmount()), swell: 9 }, 0.5);
  move({ gate: 0, right: EMPTY, pass: 0 }, 0.4);
}

function sendPayment(): void {
  const zat = Number(dial.value) * ZAT_PER_MARK;
  const id = randomHex(4).slice(2);
  if (zat < PRICE) {
    log('watcher', `skip ${id}…: item 1 costs ${PRICE} zat, got ${zat}`);
    if (!still) gsap.fromTo('#gate-leaf', { x: 0 }, { keyframes: { x: [0, 3, -3, 2, 0] }, duration: 0.35 });
    return;
  }
  settled = id;
  again.disabled = false;
  log('watcher', `settled zcash ${id}…`);
  log('contract', 'ZecPaid, pass minted');
  Object.assign(water, { passX: 430, pass: 1 });
  move({ gate: 1, right: FILLED }, 0.9);
  move({ passX: 532 }, 1.5);
  gsap.delayedCall(still ? 0 : 1.6, () => move({ gate: 0 }, 0.6));
}

/** A payment below the price, one that covers it, and the same one sent twice. */
export function startShortPayment(): void {
  drawRuler();
  showAmount();
  drawTank();
  dial.addEventListener('input', setAmount);
  dial.addEventListener('change', () => move({ swell: 5 }));
  el('send').addEventListener('click', sendPayment);
  again.addEventListener('click', () => settled && log('contract', `AlreadySettled(0x${settled}…), nothing minted`));
  if (still) return;
  const waves = gsap.to(water, { phase: Math.PI * 20, duration: 34, ease: 'none', repeat: -1, paused: true, onUpdate: drawTank });
  const tank = ScrollTrigger.create({ trigger: '#tank', start: 'top bottom', end: 'bottom top', onToggle: ({ isActive }) => waves.paused(!isActive || isPaused()) });
  onPause((paused) => waves.paused(paused || !tank.isActive));
}
