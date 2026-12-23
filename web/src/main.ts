import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-600.css';
import '@fontsource/atkinson-hyperlegible-mono/latin-400.css';
import './style.css';
import { formatUnits, getAddress, isAddress, toHex } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import type { passReader } from './chain.ts';
import { ITEMS, loadConfig, type Config, type Item } from './config.ts';
import { reveal, stamp, startSmoothScroll, traceSteps } from './motion.ts';
import { setTicket, startTicket } from './ticket.ts';
import { paymentUri, payWithNoir, type PaymentRequest } from './zcash.ts';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

const form = el<HTMLFormElement>('order');
const recipientInput = el<HTMLInputElement>('recipient');
const submit = el<HTMLButtonElement>('submit');
const noirButton = el<HTMLButtonElement>('noir');
const retry = el<HTMLButtonElement>('retry');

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
      const price = Object.assign(document.createElement('span'), { textContent: `${formatUnits(zat, 8)} TAZ` });
      label.append(radio, item.name, price);
      return label;
    }),
  );
  submit.disabled = false;
}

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
        stamp(el('stamp'));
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
  if (!el('step-ref').dataset.written) return;
  delete el('step-ref').dataset.written;
  request = null;
  window.clearTimeout(poll);
  el('pay').hidden = true;
  el('stamp').hidden = true;
  el('code').innerHTML = '';
  el('example-note').textContent = 'The order changed. These values belong to the previous one.';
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
  el('step-memo').textContent = memo;
  el('step-ref').textContent = ref;
  void import('./pool.ts').then(({ barcode }) => (el('code').innerHTML = barcode(ref)));
  el('step-ref').dataset.written = 'true';
  el('step-amount').textContent = `${amount} TAZ`;
  el('step-owner').textContent = recipient;
  el('example-note').textContent = 'These are the values of the order you just wrote.';
  return { memo, amount };
}

function showPayment(config: Config | null, order: { memo: string; amount: string }): void {
  el('stamp').hidden = true;
  if (!config) {
    status('preview', 'Preview only. Nothing was sent or minted.');
    // On a phone the ticket sits below the form, so bring the result into view.
    el('token').scrollIntoView({ block: 'nearest' });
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
  startSmoothScroll();
  startTicket(el('viewer'), el('viewer-note'));
  traceSteps(el('steps'), el('rail'));
  // The background is decoration on top of a working page, so it loads after it.
  void import('./pool.ts').then(({ startPool }) => startPool(el<HTMLCanvasElement>('pool'), () => el('step-memo').textContent ?? ''));

  const config = loadConfig();
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const order = writeOrder();
    if (order) showPayment(config, order);
  });
  el('sample').addEventListener('click', () => {
    recipientInput.value = getAddress(randomHex(20));
    discardOrder();
  });
  const action = config ? 'Create payment' : 'Preview the order';
  form.addEventListener('input', () => {
    discardOrder();
    priceAction(action);
  });
  noirButton.addEventListener('click', () => void onNoir());
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-copy]');
    if (!button) return;
    const label = button.querySelector('span[aria-hidden]');
    if (!label) return;
    void navigator.clipboard.writeText(el(button.dataset.copy ?? '').textContent ?? '').then(
      () => {
        label.textContent = 'Copied';
        el('copy-status').textContent = 'Copied';
        window.setTimeout(() => {
          label.textContent = 'Copy';
          el('copy-status').textContent = '';
        }, 1500);
      },
      () => (el('copy-status').textContent = 'Copy failed. Select the text instead.'),
    );
  });

  if (config) {
    retry.addEventListener('click', () => void loadPrices(config));
    void loadPrices(config).then(() => priceAction(action));
    return;
  }
  notice('The pass contract is not on BSC testnet yet, so nothing can be paid. You can still write an order and see who could read each line.', 'Preview mode.');
  renderItems(ITEMS.map((item) => ({ item, zat: item.plannedZat })));
  priceAction(action);
}

start();
