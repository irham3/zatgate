import { formatUnits, getAddress, isAddress } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import { ITEMS } from './config.ts';
import { el, shorten, write } from './dom.ts';
import type { Lock } from './lock/lock.ts';
import { animate, EASE, fieldError, gsap, isPaused, onPause, say, setPaused, still } from './motion.ts';
import { randomNonce } from './random.ts';
import { openHeroLock } from './stage.ts';

/** The one live run, on 26 December 2026. docs/submission.md holds the evidence. */
const LIVE_ORDER = { itemId: 1, recipient: '0x90C1AC6088947e360678d974c5e8e9e88Da33FcB', nonce: '1d3d39ed80eb8310' } as const;
const LIVE_MEMO = buildMemo(LIVE_ORDER);
const LOCK_END = 4;
const MINTED_AT = 3.25;
const SECONDS = 8.2;

const form = el<HTMLFormElement>('order');
const recipient = el<HTMLInputElement>('to');
const trip = { t: 0 };
let nonce: string = LIVE_ORDER.nonce;
let lock: Lock | null = null;
let run: gsap.core.Tween | null = null;
let paid: string | null = null;

function selected(): { id: number; name: string; price: string } {
  const id = Number(new FormData(form).get('item'));
  const item = ITEMS.find((candidate) => candidate.id === id) ?? ITEMS[0];
  return { id: item.id, name: item.name, price: formatUnits(item.plannedZat, 8) };
}

/** The memo for what the form says now, or null while the address is not usable. */
function currentMemo(): string | null {
  const address = recipient.value.trim();
  return isAddress(address) ? buildMemo({ itemId: selected().id, recipient: getAddress(address), nonce }) : null;
}

function storyAt(t: number): string {
  if (t === 0) return 'The payment waits at the first gate';
  if (t < 0.95) return 'The private payment enters the lock';
  if (t < 2.02) return 'The ZEC stays with the merchant';
  if (t < 3) return 'The contract checks the order';
  if (t < 3.9) return 'Only the pass goes through';
  return 'Pass delivered. The payer stays private';
}

function sail(t: number): void {
  trip.t = t;
  if (lock) lock.state.t = t;
  say(el('say'), storyAt(t));
}

/** What BNB Chain has stored: nothing, or the pass this memo paid for. */
function store(memo: string | null): void {
  const live = memo === LIVE_MEMO;
  const put = (id: string, text: string): void => {
    if (write(el(id), text) && memo && !still) animate(el(id), { opacity: [0, 1], x: [-8, 0] }, { duration: 0.35, ease: EASE });
  };
  put('verdict', memo ? (live ? 'Pass #1 minted' : 'Pass minted') : 'No pass yet');
  put('verdict-sub', memo ? (live ? '26 Dec 2026, BSC testnet' : 'simulated in your browser') : 'Pay to mint one');
  put('stored-owner', memo ? shorten(memo.split(':')[2] ?? '') : 'none');
  put('stored-ref', memo ? shorten(orderRef(memo), 10, 6) : 'none');
  el('mint-line').classList.toggle('on', Boolean(memo));
}

function showOrder(): void {
  const memo = currentMemo();
  const { id, name, price } = selected();
  el('memo').textContent = memo ?? 'Written once the address is valid';
  el('pay-label').textContent = `${paid && paid === memo ? 'Replay' : 'Pay'} ${price} TAZ`;
  el('mode').textContent = `${memo === LIVE_MEMO ? 'Replays our testnet payment of 26 Dec 2026' : 'A simulation with your order'}. TAZ is testnet ZEC. No coins move here`;
  if (!lock) return;
  lock.state.crates = id === 1 ? 1 : 3;
  lock.name(name);
  lock.draw();
}

function deliver(memo: string): void {
  run = null;
  paid = memo;
  store(memo);
  sail(LOCK_END);
  showOrder();
}

function send(memo: string): void {
  run?.kill();
  store(null);
  if (still) {
    deliver(memo);
    return;
  }
  sail(0);
  let minted = false;
  run = gsap.to(trip, {
    t: LOCK_END,
    duration: SECONDS,
    ease: 'none',
    onUpdate: () => {
      sail(trip.t);
      if (minted || trip.t < MINTED_AT) return;
      minted = true;
      store(memo);
    },
    onComplete: () => deliver(memo),
  });
}

function editOrder(): void {
  const live = selected().id === LIVE_ORDER.itemId && recipient.value.trim() === LIVE_ORDER.recipient;
  if (live) nonce = LIVE_ORDER.nonce;
  else if (nonce === LIVE_ORDER.nonce) nonce = randomNonce();
  run?.kill();
  run = null;
  paid = null;
  fieldError(recipient, el('to-error'), '');
  store(null);
  sail(0);
  showOrder();
}

function submitOrder(): void {
  const memo = currentMemo();
  if (!memo) {
    fieldError(recipient, el('to-error'), 'That is not a BNB Chain address. It starts with 0x and has 42 characters');
    recipient.focus();
    return;
  }
  if (isPaused() && !still) setPaused(false);
  send(memo);
}

/** The first screen: one payment, from the form through the lock to the contract. */
export async function startHero(): Promise<void> {
  form.addEventListener('input', editOrder);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitOrder();
  });
  onPause((paused) => run?.paused(paused));
  showOrder();
  lock = await openHeroLock(el<HTMLCanvasElement>('lock'), el('gap'));
  sail(trip.t);
  showOrder();
  const untouched = (): boolean => !run && !paid && currentMemo() === LIVE_MEMO;
  if (still) send(LIVE_MEMO);
  else window.setTimeout(() => {
    if (untouched() && !isPaused()) send(LIVE_MEMO);
  }, 900);
}
