import { formatUnits, getAddress, isAddress } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import { BSC_RPC, ITEMS } from './config.ts';
import { el, shorten, write } from './dom.ts';
import { END, openFilm } from './film.ts';
import filmUrl from './lock-film/hero.mp4';
import { LIVE } from './live.ts';
import { animate, EASE, fieldError, fold, say, still } from './motion.ts';
import { randomNonce } from './random.ts';

const MINTED_AT = 3.25;

const form = el<HTMLFormElement>('order');
const recipient = el<HTMLInputElement>('to');
const film = openFilm(el('hero-film'), filmUrl);
let nonce: string = LIVE.nonce;
/** The order whose pass the first screen shows as delivered. */
let paid: string | null = LIVE.memo;

function selected(): { id: number; price: string } {
  const id = Number(new FormData(form).get('item'));
  const item = ITEMS.find((candidate) => candidate.id === id) ?? ITEMS[0];
  return { id: item.id, price: formatUnits(item.plannedZat, 8) };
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
  if (t < 2.7) return 'The contract checks the order';
  if (t < 3.9) return 'Only the pass goes through';
  return 'Pass delivered. The payer stays private';
}

const tell = (t: number): void => say(el('say'), storyAt(t));

/** What BNB Chain has stored: nothing, or the pass this memo paid for. */
function store(memo: string | null): void {
  const live = memo === LIVE.memo;
  const put = (id: string, text: string): void => {
    if (write(el(id), text) && memo && !still) animate(el(id), { opacity: [0, 1], x: [-8, 0] }, { duration: 0.35, ease: EASE });
  };
  put('verdict', memo ? (live ? 'Pass #1 minted' : 'Pass minted') : 'No pass yet');
  put('verdict-sub', memo ? (live ? '26 Dec 2026, BSC testnet' : 'simulated in your browser') : 'Pay to mint one');
  put('stored-owner', memo ? shorten(memo.split(':')[2] ?? '') : 'none');
  put('stored-ref', memo ? shorten(orderRef(memo), 10, 6) : 'none');
  el('check').inert = !live;
  fold(el('read-answer'), false);
  el('mint-line').classList.toggle('on', Boolean(memo));
}

function showOrder(): void {
  const memo = currentMemo();
  const { price } = selected();
  el('memo').textContent = memo ?? 'Written once the address is valid';
  el('pay-label').textContent = `${paid && paid === memo ? 'Replay' : 'Pay'} ${price} TAZ`;
  el('mode').textContent = `${memo === LIVE.memo ? 'This replays our testnet payment of 26 December 2026.' : 'This simulates your order in the browser.'} TAZ is test ZEC, and nothing is spent here.`;
}

async function send(memo: string): Promise<void> {
  paid = null;
  store(null);
  let minted = false;
  const arrived = await film.play(0, END, (t) => {
    tell(t);
    if (minted || t < MINTED_AT) return;
    minted = true;
    store(memo);
  });
  if (!arrived) return;
  paid = memo;
  showOrder();
}

function editOrder(): void {
  const live = selected().id === LIVE.itemId && recipient.value.trim() === LIVE.recipient;
  if (live) nonce = LIVE.nonce;
  else if (nonce === LIVE.nonce) nonce = randomNonce();
  paid = null;
  fieldError(recipient, el('to-error'), '');
  store(null);
  film.rest(0);
  tell(0);
  showOrder();
}

function submitOrder(): void {
  const memo = currentMemo();
  if (!memo) {
    fieldError(recipient, el('to-error'), 'That is not a BNB Chain address. It starts with 0x and has 42 characters');
    recipient.focus();
    return;
  }
  void send(memo);
}

/** Asks the contract itself for the pass of the live order, and prints its answer. */
async function readContract(): Promise<void> {
  const button = el<HTMLButtonElement>('read');
  const answer = el('read-answer');
  button.disabled = true;
  try {
    const { passReader } = await import('./chain.ts');
    const found = await passReader({ pass: LIVE.contract, rpcUrl: BSC_RPC }).storedPass(LIVE.ref);
    if (!found) throw new Error('No pass is stored for this order');
    write(el('verdict'), `Pass #${found.token} minted`);
    write(el('stored-owner'), shorten(found.owner));
    answer.textContent = `The contract answered at block ${found.block.toLocaleString('en')}`;
  } catch {
    answer.textContent = 'BSC testnet did not answer. Try again in a moment';
  } finally {
    button.disabled = false;
  }
  fold(answer, true);
}

/** The first screen: one payment, from the form through the lock to the contract. */
export function startHero(): void {
  form.addEventListener('input', editOrder);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    submitOrder();
  });
  el('read').addEventListener('click', () => void readContract());
  showOrder();
  store(LIVE.memo);
  tell(END);
  window.addEventListener('load', film.load, { once: true });
}
