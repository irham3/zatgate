import './fonts.ts';
import './style.css';
import { formatUnits, getAddress, isAddress, toHex } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import { LOCK, narrow, openCanal, still } from './canal.ts';
import type { passReader } from './chain.ts';
import { ITEMS, loadConfig, type Config, type Item } from './config.ts';
import { el, wireCopyButtons, wireHeader } from './dom.ts';
import { gsap, reveal } from './motion.ts';
import type { Canal } from './scene.ts';
import { setTicket, startTicket } from './ticket.ts';
import { paymentUri, payWithNoir, type PaymentRequest } from './zcash.ts';

const form = el<HTMLFormElement>('order');
const recipientInput = el<HTMLInputElement>('recipient');
const submit = el<HTMLButtonElement>('submit');
const noirButton = el<HTMLButtonElement>('noir');
const retry = el<HTMLButtonElement>('retry');

let boat: Canal | null = null;

/** The chosen pass and address are painted on the boat, one crate of ZEC per 0.001. */
function paintBoat(): void {
  const selected = form.querySelector<HTMLInputElement>('input[name=item]:checked');
  if (!boat || !selected) return;
  boat.paint({ name: selected.dataset.name ?? '', small: recipientInput.value.trim() || 'your address here' });
  boat.state.crates = Math.max(1, Math.round(Number(selected.dataset.zat) / 100_000));
}

/** `cover` hides the cargo once the payment is encrypted; `minted` hands the pass over. */
function moveCargo(cover: number, minted: number): void {
  if (boat) gsap.to(boat.state, { cover, minted, duration: still ? 0 : 1.2, ease: 'power2.inOut', overwrite: true });
}

function notice(message: string, title = ''): void {
  el('notice-title').textContent = title;
  el('notice-text').textContent = message;
  el('notice').hidden = !message;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));
/** The status line under the ticket; the state drives its marker. */
function status(state: 'idle' | 'preview' | 'waiting' | 'minted', text: string): void {
  el('token').dataset.state = state;
  el('token').textContent = text;
}

const randomHex = (bytes: number): `0x${string}` => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

// The BSC client is only downloaded once there is a contract to talk to.
const reading = async (config: Config): Promise<ReturnType<typeof passReader>> => (await import('./chain.ts')).passReader(config);

function renderItems(prices: { item: Item; zat: bigint }[]): void {
  el('items').replaceChildren(
    ...prices.map(({ item, zat }, index) => {
      const label = document.createElement('label');
      label.className = 'item';
      const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'item', value: String(item.id), checked: index === 0 });
      radio.dataset.name = item.name;
      radio.dataset.zat = String(zat);
      const name = Object.assign(document.createElement('b'), { textContent: item.name });
      const price = Object.assign(document.createElement('span'), { textContent: `${formatUnits(zat, 8)} TAZ` });
      label.append(radio, name, price);
      return label;
    }),
  );
  submit.disabled = false;
  paintBoat();
}

let written = false;
let request: PaymentRequest | null = null;
let poll: number | undefined;

function watchMint(reader: ReturnType<typeof passReader>, memo: string): void {
  window.clearTimeout(poll);
  const ref = orderRef(memo);
  const check = async (): Promise<void> => {
    try {
      const token = await reader.tokenOfOrder(ref);
      // The order may have changed while this call was in flight.
      if (request?.memo !== memo) return;
      if (token > 0n) {
        status('minted', `ZPASS #${token} minted`);
        moveCargo(0, 1);
        return;
      }
    } catch {
      // A public RPC hiccup is not worth showing; the next poll retries.
    }
    if (request?.memo === memo) poll = window.setTimeout(() => void check(), 6000);
  };
  void check();
}

function addressError(shown: boolean): void {
  recipientInput.setAttribute('aria-invalid', String(shown));
  recipientInput.setAttribute('aria-describedby', shown ? 'recipient-hint recipient-error' : 'recipient-hint');
  el('recipient-error').hidden = !shown;
}

/** An edited form must not leave the old amount and memo payable. */
function discardOrder(): void {
  addressError(false);
  if (!written) return;
  written = false;
  request = null;
  window.clearTimeout(poll);
  el('pay').hidden = true;
  moveCargo(0, 0);
  status('idle', 'The order changed. Create it again.');
}

/** The action names its price, so nobody has to look back up the form. */
function priceAction(label: string): void {
  const zat = form.querySelector<HTMLInputElement>('input[name=item]:checked')?.dataset.zat;
  submit.textContent = zat ? `${label}, ${formatUnits(BigInt(zat), 8)} TAZ` : label;
}

/** Writes the order into the ticket. Returns null when the address is not usable. */
function writeOrder(): { memo: string; amount: string } | null {
  const selected = form.querySelector<HTMLInputElement>('input[name=item]:checked');
  const value = recipientInput.value.trim();
  const valid = isAddress(value);
  addressError(!valid);
  if (!valid || !selected) {
    recipientInput.focus();
    return null;
  }
  const recipient = getAddress(value);
  const amount = formatUnits(BigInt(selected.dataset.zat ?? '0'), 8);
  const memo = buildMemo({ itemId: Number(selected.value), recipient, nonce: randomHex(8).slice(2) });
  const ref = orderRef(memo);
  setTicket({ amount: `${amount} TAZ`, memo, pass: selected.dataset.name ?? '', owner: recipient, ref });
  written = true;
  moveCargo(1, 0);
  return { memo, amount };
}

function showPayment(config: Config | null, order: { memo: string; amount: string }): void {
  if (!config) {
    status('preview', 'Preview only. Nothing was sent or minted.');
    el('token').scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    return;
  }
  request = { to: config.merchant, ...order };
  status('waiting', 'Waiting for your payment');
  el('m-address').textContent = request.to;
  el('m-amount').textContent = order.amount;
  el('m-memo').textContent = order.memo;
  el<HTMLAnchorElement>('m-uri').href = paymentUri(request);
  el('pay-status').textContent = '';
  noirButton.disabled = false;
  reveal(el('pay'));
  el('pay').scrollIntoView({ block: 'nearest' });
  void reading(config).then((reader) => watchMint(reader, order.memo));
}

async function onNoir(): Promise<void> {
  const order = request;
  if (!order) return;
  noirButton.disabled = true;
  el('pay-status').textContent = 'Approve the payment in Noir Wallet. Building the shielded proof can take a minute.';
  try {
    const txid = await payWithNoir(order);
    if (request !== order) return;
    el('pay-status').textContent = `Sent. Zcash transaction ${txid}. The pass appears after one confirmation, about two minutes.`;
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
    notice('Nothing can be paid until they load. Check your connection, then try again.', 'Could not read prices from BSC testnet.');
    retry.hidden = false;
  }
}

function start(): void {
  wireHeader();
  startTicket(el('viewer'), el('viewer-note'));
  wireCopyButtons(el('copy-status'));
  const canvas = el<HTMLCanvasElement>('mooring');
  const measure = () => {
    const { width, height } = canvas.getBoundingClientRect();
    return { width, height, ground: height - 6, reach: narrow.matches ? 9.4 : Math.max(11, 6 * (width / height)), close: true, yaw: -0.1, pitch: 0.13, offsetX: narrow.matches ? 0 : -width * 0.17 };
  };
  void openCanal(canvas, { ...LOCK, boatLength: 8.4, moored: true, style: { portholes: 0, trees: 0.42 } }, measure).then((canal) => {
    boat = canal;
    paintBoat();
    if (written) moveCargo(1, 0);
  });

  const config = loadConfig();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const order = writeOrder();
    if (order) showPayment(config, order);
  });
  // An example address has no key, so a pass sent there would be lost. Preview mode only.
  el('sample').hidden = config !== null;
  el('sample').addEventListener('click', () => {
    recipientInput.value = getAddress(randomHex(20));
    discardOrder();
    paintBoat();
  });
  const action = config ? 'Create payment' : 'Preview the order';
  form.addEventListener('input', () => {
    discardOrder();
    priceAction(action);
    paintBoat();
  });
  noirButton.addEventListener('click', () => void onNoir());
  if (config) {
    retry.addEventListener('click', () => void loadPrices(config));
    void loadPrices(config).then(() => priceAction(action));
    return;
  }
  notice('The payment watcher runs only for tests, so this page takes no payment. You can still write an order and see who could read each line.', 'Preview mode.');
  renderItems(ITEMS.map((item) => ({ item, zat: item.plannedZat })));
  priceAction(action);
}

start();
