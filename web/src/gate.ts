import { formatUnits, toHex } from 'viem';
import { still } from './canal.ts';
import { ITEMS } from './config.ts';
import { el } from './dom.ts';
import { gsap } from './motion.ts';

/** One drawn crate is 0.0001 ZEC. */
const CRATE_ZAT = 10_000n;
const WATER = 285;
const [dayPass] = ITEMS;

/** The merchant's rule on its own: the gate opens for a full payment, and only once. */
export function startGate(): void {
  const amount = el<HTMLInputElement>('payment');
  const again = el<HTMLButtonElement>('again');
  const log = el('log');
  const crates = [...el<SVGGElement>('crates').children];
  const boat = { out: 0 };
  const settled = new Set<string>();
  let payment: { txid: string; zat: bigint } | null = null;
  const zat = (): bigint => BigInt(amount.value) * CRATE_ZAT;

  const drawBoat = (): void => {
    const drop = 104 * Math.min(1, Math.max(0, boat.out - 0.35) * 2);
    el<SVGGElement>('vessel').setAttribute('transform', `translate(${boat.out * 640 + 88} ${WATER + 12 + drop})`);
  };
  const showAmount = (): void => {
    el('paid').textContent = `${formatUnits(zat(), 8)} ZEC`;
    crates.forEach((crate, i) => crate.setAttribute('visibility', i < Number(amount.value) ? 'visible' : 'hidden'));
  };
  const close = (): void => {
    payment = null;
    again.disabled = true;
    gsap.killTweensOf([boat, '#leaf']);
    el<SVGGElement>('vessel-pass').setAttribute('visibility', 'hidden');
    gsap.to(boat, { out: 0, duration: still ? 0 : 0.5, onUpdate: drawBoat });
    gsap.to('#leaf', { y: 0, x: 0, duration: still ? 0 : 0.5 });
  };
  const send = ({ txid, zat: paid }: { txid: string; zat: bigint }): void => {
    const id = `${txid.slice(0, 8)}…`;
    if (settled.has(txid)) {
      log.textContent = `Payment ${id} was already used. No second pass`;
      if (!still) gsap.fromTo('#leaf', { x: -5 }, { x: 0, duration: 0.5, ease: 'elastic.out(1.4, 0.25)' });
      return;
    }
    if (paid < dayPass.plannedZat) {
      log.textContent = `Payment ${id} is short: ${formatUnits(paid, 8)} of ${formatUnits(dayPass.plannedZat, 8)} ZEC. No pass`;
      if (!still) gsap.timeline({ onUpdate: drawBoat }).to(boat, { out: 0.06, duration: 0.5, ease: 'power2.in' }).to(boat, { out: 0, duration: 0.9, ease: 'bounce.out' });
      return;
    }
    settled.add(txid);
    log.textContent = `Payment ${id} is enough. One pass handed over${paid > dayPass.plannedZat ? ', and the merchant keeps the extra' : ''}`;
    el<SVGGElement>('vessel-pass').setAttribute('visibility', 'visible');
    gsap.timeline({ onUpdate: drawBoat })
      .to('#leaf', { y: -470, duration: still ? 0 : 0.8, ease: 'power2.inOut' })
      .to(boat, { out: 0.53, duration: still ? 0 : 1.8, ease: 'power1.inOut' })
      .to('#leaf', { y: 0, duration: still ? 0 : 0.7 });
  };

  amount.addEventListener('input', () => {
    close();
    showAmount();
    log.textContent = 'Nothing sent yet';
  });
  el('send').addEventListener('click', () => {
    if (payment && settled.has(payment.txid)) close();
    payment = { txid: toHex(crypto.getRandomValues(new Uint8Array(32))).slice(2), zat: zat() };
    send(payment);
    again.disabled = false;
  });
  again.addEventListener('click', () => {
    if (payment) send(payment);
  });
  showAmount();
  drawBoat();
}
