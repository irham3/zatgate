import './fonts.ts';
import './style.css';
import { formatUnits, getAddress, isAddress } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import type { passReader } from './chain.ts';
import { ITEMS, loadConfig, type Config, type Item } from './config.ts';
import { el, shorten, wireCopyButtons } from './dom.ts';
import type { Lock } from './lock/lock.ts';
import { fieldError, fold, gsap, say, startEntrances, startSmoothScroll, still, wirePause } from './motion.ts';
import { randomAddress, randomNonce } from './random.ts';
import { startSheet } from './sheet.ts';
import { openHeroLock } from './stage.ts';
import { paymentUri, payWithNoir, type PaymentRequest } from './zcash.ts';

type Reader = ReturnType<typeof passReader>;
type Place = keyof typeof PLACES;

/** Where the boat lies for each state of the order, and what the plate under it says. */
const PLACES = {
  outside: { t: 0, story: 'The payment waits at the first gate' },
  sealed: { t: 0.95, story: 'Your order is sealed in the memo' },
  delivered: { t: 4, story: 'Only the pass went through' },
} as const;

const form = el<HTMLFormElement>('order');
const recipientInput = el<HTMLInputElement>('recipient');
const submit = el<HTMLButtonElement>('submit');
const noirButton = el<HTMLButtonElement>('noir');
const retry = el<HTMLButtonElement>('retry');
const setSheet = startSheet();

let lock: Lock | null = null;
let place: Place = 'outside';
let written = false;
let request: PaymentRequest | null = null;
let poll: number | undefined;

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));
const selectedItem = (): HTMLInputElement | null => form.querySelector<HTMLInputElement>('input[name=item]:checked');

// The BSC client is only downloaded once there is a contract to talk to.
const reading = async (config: Config): Promise<Reader> => (await import('./chain.ts')).passReader(config);

/** The chosen pass lies on the boat, under one crate of ZEC or a full load. */
function loadBoat(): void {
  const item = selectedItem();
  if (!lock || !item) return;
  lock.state.crates = item.value === '1' ? 1 : 3;
  lock.name(item.dataset.name ?? '');
  lock.draw();
}

function sail(to: Place): void {
  place = to;
  const { t, story } = PLACES[to];
  say(el('say'), story);
  if (!lock) return;
  gsap.to(lock.state, { t, duration: still ? 0 : 1.2 + Math.abs(t - lock.state.t), ease: 'sine.inOut', overwrite: true, onComplete: lock.draw });
}

function status(title: string, detail: string): void {
  say(el('token'), title);
  say(el('token-detail'), detail);
}

function notice(text: string, title = ''): void {
  el('notice-title').textContent = title;
  el('notice-text').textContent = text;
  el('notice').hidden = !text;
}

/** The action names its price, so nobody has to look back up the form. */
function priceAction(label: string): void {
  const zat = selectedItem()?.dataset.zat;
  submit.textContent = zat ? `${label}, ${formatUnits(BigInt(zat), 8)} TAZ` : label;
}

function renderItems(prices: { item: Item; zat: bigint }[]): void {
  el('items').replaceChildren(
    ...prices.map(({ item, zat }, index) => {
      const label = Object.assign(document.createElement('label'), { className: 'opt' });
      const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'item', value: String(item.id), checked: index === 0 });
      radio.dataset.name = item.name;
      radio.dataset.zat = String(zat);
      const name = Object.assign(document.createElement('span'), { textContent: item.name });
      const price = Object.assign(document.createElement('code'), { textContent: `${formatUnits(zat, 8)} TAZ` });
      label.append(radio, name, price);
      return label;
    }),
  );
  submit.disabled = false;
  loadBoat();
}

function watchMint(reader: Reader, memo: string): void {
  window.clearTimeout(poll);
  const ref = orderRef(memo);
  const check = async (): Promise<void> => {
    try {
      const token = await reader.tokenOfOrder(ref);
      // The order may have changed while this call was in flight.
      if (request?.memo !== memo) return;
      if (token > 0n) {
        status(`Pass #${token} minted`, 'It is on BSC testnet, at your address');
        sail('delivered');
        return;
      }
    } catch {
      // A public RPC hiccup is not worth showing; the next poll retries.
    }
    if (request?.memo === memo) poll = window.setTimeout(() => void check(), 6000);
  };
  void check();
}

function showStored(pass: string, owner: string, ref: string): void {
  say(el('stored-pass'), pass);
  say(el('stored-owner'), owner);
  say(el('stored-ref'), ref);
}

/** An edited form must not leave the old amount and memo payable. */
function discardOrder(): void {
  fieldError(recipientInput, el('recipient-error'), '');
  if (!written) return;
  written = false;
  request = null;
  window.clearTimeout(poll);
  fold(el('pay'), false);
  showStored('none', 'none', 'none');
  status('The order changed', 'Create it again to get a new memo');
  sail('outside');
}

/** Writes the order into the sheet. Returns null when the address is not usable. */
function writeOrder(): { memo: string; amount: string } | null {
  const item = selectedItem();
  const value = recipientInput.value.trim();
  if (!isAddress(value) || !item) {
    fieldError(recipientInput, el('recipient-error'), 'Enter a BSC address: 0x and 40 characters, with a valid checksum');
    recipientInput.focus();
    return null;
  }
  fieldError(recipientInput, el('recipient-error'), '');
  const owner = getAddress(value);
  const pass = item.dataset.name ?? '';
  const amount = formatUnits(BigInt(item.dataset.zat ?? '0'), 8);
  const memo = buildMemo({ itemId: Number(item.value), recipient: owner, nonce: randomNonce() });
  const ref = orderRef(memo);
  setSheet({ amount: `${amount} TAZ`, memo, pass, owner, ref });
  showStored(pass, shorten(owner), shorten(ref, 10, 6));
  written = true;
  sail('sealed');
  return { memo, amount };
}

function showPayment(config: Config | null, order: { memo: string; amount: string }): void {
  if (!config) {
    status('Order written', 'Preview only. Nothing was sent or minted');
    return;
  }
  request = { to: config.merchant, ...order };
  status('Waiting for your payment', 'The pass appears after one Zcash confirmation');
  el('m-address').textContent = request.to;
  el('m-amount').textContent = order.amount;
  el('m-memo').textContent = order.memo;
  el<HTMLAnchorElement>('m-uri').href = paymentUri(request);
  el('pay-status').textContent = '';
  noirButton.disabled = false;
  fold(el('pay'), true);
  void reading(config).then((reader) => watchMint(reader, order.memo));
}

async function onNoir(): Promise<void> {
  const order = request;
  if (!order) return;
  noirButton.disabled = true;
  el('pay-status').textContent = 'Approve the payment in Noir Wallet. Building the shielded proof can take a minute';
  try {
    const txid = await payWithNoir(order);
    if (request !== order) return;
    el('pay-status').textContent = `Sent. Zcash transaction ${txid}. The pass appears after one confirmation, about two minutes`;
  } catch (error) {
    if (request !== order) return;
    el('pay-status').textContent = message(error);
    noirButton.disabled = false;
  }
}

async function loadPrices(config: Config): Promise<void> {
  notice('');
  retry.hidden = true;
  el('items').textContent = 'Reading prices from BSC testnet…';
  try {
    renderItems(await (await reading(config)).prices());
  } catch {
    el('items').textContent = '';
    notice('Nothing can be paid until they load. Check your connection, then try again', 'Could not read prices from BSC testnet.');
    retry.hidden = false;
  }
}

function wireForm(config: Config | null, action: string): void {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const order = writeOrder();
    if (order) showPayment(config, order);
  });
  form.addEventListener('input', () => {
    discardOrder();
    priceAction(action);
    loadBoat();
  });
  // An example address has no key, so a pass sent there would be lost. Preview mode only.
  el('sample').hidden = config !== null;
  el('sample').addEventListener('click', () => {
    recipientInput.value = randomAddress();
    discardOrder();
  });
  noirButton.addEventListener('click', () => void onNoir());
}

function start(): void {
  wirePause();
  startSmoothScroll();
  wireCopyButtons(el('copy-status'));
  startEntrances('.sheet, .readers h2');
  void openHeroLock(el<HTMLCanvasElement>('lock'), el('gap')).then((opened) => {
    lock = opened;
    loadBoat();
    if (written) sail(place);
  });

  const config = loadConfig();
  const action = config ? 'Create payment' : 'Preview the order';
  wireForm(config, action);
  if (config) {
    retry.addEventListener('click', () => void loadPrices(config));
    void loadPrices(config).then(() => priceAction(action));
    return;
  }
  notice('This page takes no payment, because the watcher runs only for tests. You can still write an order and see who could read it', 'Preview mode.');
  renderItems(ITEMS.map((item) => ({ item, zat: item.plannedZat })));
  priceAction(action);
}

start();
