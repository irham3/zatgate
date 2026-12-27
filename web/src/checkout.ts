import './fonts.ts';
import './style.css';
import './scene.css';
import './counter.css';
import { formatUnits, getAddress, type Address } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import { readRecipient } from '../../shared/address.ts';
import type { TillStatus } from '../../shared/till.ts';
import { openBoats } from './boats.ts';
import type { passReader } from './chain.ts';
import { ITEMS, type Item } from './config.ts';
import { all, el, shorten, wireCopyButtons } from './dom.ts';
import { fieldError, say, startEntrances, startSmoothScroll } from './motion.ts';
import { openDesk } from './payment.ts';
import { randomAddress, randomNonce } from './random.ts';
import { forgetOrder, savedOrder, saveOrder } from './saved.ts';
import { startSheet } from './sheet.ts';
import { CLOSED, tillStatus } from './till.ts';

type Reader = ReturnType<typeof passReader>;
type Place = keyof typeof PLACES;
type OpenTill = Extract<TillStatus, { open: true }> & { reader: Reader };

/** Where the boat lies for each state of the order, and what the plate under it says. */
const PLACES = {
  outside: { t: 0, story: 'The lock waits for your order' },
  sealed: { t: 0.95, story: 'Your order is sealed in the memo' },
  delivered: { t: 4, story: 'Only the pass went through' },
} as const;
const WAITING = ['Waiting for your payment', 'The pass appears after one Zcash confirmation'] as const;
const POLL_MS = 6000;
/** Failed reads in a row before the page says so. A public node drops one now and then. */
const QUIET_FAILURES = 3;

/** For a buyer who comes back to an order while the watcher or the chain is away. */
const KEPT = 'Your last order is kept in this browser and shows again when payments are back. If you paid it, do not pay again.';

const form = el<HTMLFormElement>('order');
const recipientInput = el<HTMLInputElement>('recipient');
const submit = el<HTMLButtonElement>('submit');
const retry = el<HTMLButtonElement>('retry');
const setSheet = startSheet();
const lenis = startSmoothScroll();
const boats = openBoats('hero-film');
const desk = openDesk({
  onReported: (txid) => memo && saveOrder(memo, txid),
  onPaying: (busy) => (submit.disabled = busy),
  reveal: showDesk,
  onSettled: (bscTx) => {
    if (bscTx) el<HTMLAnchorElement>('receipt').href = `https://testnet.bscscan.com/tx/${bscTx}`;
  },
});

let till: OpenTill | null = null;
let place: Place = 'outside';
/** The memo of the order on the page, or null while the form is still being filled in. */
let memo: string | null = null;
let poll: number | undefined;

const selectedItem = (): HTMLInputElement | null => form.querySelector<HTMLInputElement>('input[name=item]:checked');
const itemId = (): number => Number(selectedItem()?.value ?? 1);
const priceOf = (radio: HTMLInputElement | null): string => formatUnits(BigInt(radio?.dataset.zat ?? '0'), 8);

/** The block folds or unfolds first; its final height decides where the page can scroll to. */
function showDesk(): void {
  window.setTimeout(() => (lenis ? lenis.scrollTo('#pay', { offset: -60 }) : el('pay').scrollIntoView()), 300);
}

function sail(to: Place): void {
  const from = PLACES[place].t;
  const { t, story } = PLACES[to];
  place = to;
  el('gap').dataset.place = to;
  say(el('say'), story);
  if (t > from) void boats.play(from, t);
  else boats.rest(t);
}

function status(title: string, detail: string): void {
  say(el('token'), title);
  say(el('token-detail'), detail);
}

/** The action names its price, so nobody has to look back up the form. */
function nameAction(): void {
  submit.textContent = till && memo ? 'Start a new order' : `${till ? 'Create payment' : 'Preview the order'}, ${priceOf(selectedItem())} TAZ`;
}

function renderItems(prices: { item: Item; zat: bigint }[]): void {
  const chosen = itemId();
  el('items').replaceChildren(
    ...prices.map(({ item, zat }) => {
      const label = Object.assign(document.createElement('label'), { className: 'opt' });
      const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'item', value: String(item.id), checked: item.id === chosen });
      radio.dataset.name = item.name;
      radio.dataset.zat = String(zat);
      const name = Object.assign(document.createElement('span'), { textContent: item.name });
      const price = Object.assign(document.createElement('code'), { textContent: `${formatUnits(zat, 8)} TAZ` });
      label.append(radio, name, price);
      return label;
    }),
  );
  nameAction();
}

function showStored(pass: string, owner: string, ref: string): void {
  say(el('stored-pass'), pass);
  say(el('stored-owner'), owner);
  say(el('stored-ref'), ref);
}

function deliver(token: bigint): void {
  status(`Pass #${token} minted`, 'It is on BSC testnet, at your address');
  desk.paid(`Pass #${token} is minted. It is at your address on BSC testnet.`);
  forgetOrder();
  sail('delivered');
}

/** Asks the contract itself, so the page never claims a pass that is not there. */
function watchMint(reader: Reader, watched: string): void {
  window.clearTimeout(poll);
  let failures = 0;
  const check = async (): Promise<void> => {
    try {
      const token = await reader.tokenOfOrder(orderRef(watched));
      // The order may have changed while this call was in flight.
      if (memo !== watched) return;
      if (token > 0n) {
        deliver(token);
        return;
      }
      if (failures >= QUIET_FAILURES) status(...WAITING);
      failures = 0;
    } catch (error) {
      console.error('Pass lookup', error);
      failures += 1;
      if (memo === watched && failures === QUIET_FAILURES) status('BSC testnet does not answer', 'A payment you sent is safe. This page keeps asking, so do not pay twice');
    }
    if (memo === watched) poll = window.setTimeout(() => void check(), POLL_MS);
  };
  void check();
}

/** An order that can be paid stays as it is. Changing it would throw away the memo that a payment on its way needs. */
function lockForm(locked: boolean): void {
  for (const field of all<HTMLInputElement>('input', form)) field.disabled = locked;
  nameAction();
}

function startOver(): void {
  const question = 'Have you paid this order already? Then keep it, because its pass needs it. Start a new order only if you have not paid.';
  if (place !== 'delivered' && !window.confirm(question)) return;
  discardOrder();
  recipientInput.focus();
}

/** An edited form must not leave the old amount and memo payable. */
function discardOrder(): void {
  fieldError(recipientInput, el('recipient-error'), '');
  el('next').hidden = true;
  if (memo) {
    memo = null;
    window.clearTimeout(poll);
    // Only an open till saves orders. A preview must not erase one that waits for the watcher to answer.
    if (till) forgetOrder();
    desk.close();
    showStored('none', 'none', 'none');
    status('The order changed', 'Create it again to get a new memo');
  }
  lockForm(false);
  place = 'outside';
  el('gap').dataset.place = place;
  say(el('say'), PLACES.outside.story);
  boats.choose(itemId(), PLACES.outside.t);
}

/** Puts a written order on the page: in the sheet, on the slip and on the boat. */
function showOrder(written: string, owner: Address): void {
  const item = selectedItem();
  const pass = item?.dataset.name ?? '';
  const ref = orderRef(written);
  memo = written;
  setSheet({ amount: `${priceOf(item)} TAZ`, memo: written, pass, owner, ref });
  showStored(pass, shorten(owner), shorten(ref, 10, 6));
  sail('sealed');
}

function askPayment(open: OpenTill, written: string, txid?: string): void {
  lockForm(true);
  status(...WAITING);
  desk.show({ to: open.merchant, amount: priceOf(selectedItem()), memo: written }, txid);
  watchMint(open.reader, written);
}

function writeOrder(): void {
  const recipient = readRecipient(recipientInput.value);
  if ('problem' in recipient) {
    fieldError(recipientInput, el('recipient-error'), recipient.problem);
    recipientInput.focus();
    return;
  }
  fieldError(recipientInput, el('recipient-error'), '');
  const { owner } = recipient;
  const written = buildMemo({ itemId: itemId(), recipient: owner, nonce: randomNonce() });
  showOrder(written, owner);
  if (!till) {
    status('Order written', 'This is a preview, and nothing was sent');
    el('next').hidden = false;
    // On a phone the answer is below the fold.
    el('slip').scrollIntoView({ block: 'nearest', behavior: lenis ? 'smooth' : 'auto' });
    return;
  }
  if (!saveOrder(written)) say(el('notice-text'), 'This browser does not keep data, so leave this page open until the pass arrives.');
  askPayment(till, written);
  showDesk();
}

function restoreOrder(open: OpenTill): void {
  const saved = savedOrder();
  if (!saved || memo) return;
  const radio = all<HTMLInputElement>('input[name=item]', form).find(({ value }) => Number(value) === saved.itemId);
  if (!radio) return;
  radio.checked = true;
  recipientInput.value = saved.recipient;
  nameAction();
  boats.choose(saved.itemId, PLACES.outside.t);
  showOrder(saved.memo, saved.recipient);
  askPayment(open, saved.memo, saved.txid);
}

/** Opens the checkout when a payment made now would be settled. Otherwise says why not, and stays a preview. */
async function openTill(): Promise<void> {
  retry.hidden = true;
  el('own').hidden = true;
  submit.disabled = true;
  el('notice').removeAttribute('data-open');
  say(el('notice-text'), 'Asking the watcher whether it takes payments…');
  const answer = await tillStatus();
  if (!answer.open) {
    const waiting = answer.reason !== 'setup' && savedOrder() !== null;
    say(el('notice-text'), waiting ? `${CLOSED[answer.reason]} ${KEPT}` : CLOSED[answer.reason]);
    retry.hidden = answer.reason === 'setup';
    el('own').hidden = answer.reason !== 'setup';
    return;
  }
  try {
    const { passReader } = await import('./chain.ts');
    const reader = passReader(getAddress(answer.contract));
    const prices = await reader.prices();
    till = { ...answer, reader };
    renderItems(prices);
    // An example address has no key, so a pass sent there would be lost.
    el('sample').hidden = true;
    el('notice').dataset.open = '';
    say(el('notice-text'), 'Payments are open. This is test ZEC, which has no value.');
    restoreOrder(till);
  } catch (error) {
    console.error('Prices', error);
    say(el('notice-text'), `BSC testnet did not answer, so nothing can be paid right now.${savedOrder() ? ` ${KEPT}` : ''}`);
    retry.hidden = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (till && memo) startOver();
  else writeOrder();
});
form.addEventListener('input', discardOrder);
el('sample').addEventListener('click', () => {
  recipientInput.value = randomAddress();
  discardOrder();
});
retry.addEventListener('click', () => {
  discardOrder();
  void openTill().finally(() => (submit.disabled = false));
});
wireCopyButtons(el('copy-status'));
startEntrances('.sheet, .readers h2');
renderItems(ITEMS.map((item) => ({ item, zat: item.plannedZat })));
window.addEventListener('load', boats.load, { once: true });
void openTill().finally(() => (submit.disabled = false));
