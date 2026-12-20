import '@fontsource/atkinson-hyperlegible-next/latin-400.css';
import '@fontsource/atkinson-hyperlegible-next/latin-600.css';
import '@fontsource/atkinson-hyperlegible-mono/latin-400.css';
import './style.css';
import { formatUnits, getAddress, isAddress, toHex } from 'viem';
import { buildMemo, orderRef } from '../../shared/memo.ts';
import { passReader } from './chain.ts';
import { loadConfig, type Config, type Item } from './config.ts';
import { reveal, stamp, startSmoothScroll } from './motion.ts';
import { paymentUri, payWithNoir, type PaymentRequest } from './zcash.ts';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as T;
}

const form = el<HTMLFormElement>('order');
const recipientInput = el<HTMLInputElement>('recipient');
const submit = form.querySelector('button') as HTMLButtonElement;
const noirButton = el<HTMLButtonElement>('noir');

function notice(message: string): void {
  el('notice').textContent = message;
  el('notice').hidden = !message;
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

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
}

let request: PaymentRequest | null = null;
let poll: number | undefined;

function watchMint(reader: ReturnType<typeof passReader>, memo: string): void {
  window.clearTimeout(poll);
  const ref = orderRef(memo);
  const check = async (): Promise<void> => {
    try {
      const token = await reader.tokenOfOrder(ref);
      if (token > 0n) {
        el('t-token').textContent = `ZPASS #${token}`;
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

function createOrder(config: Config, reader: ReturnType<typeof passReader>): void {
  const selected = form.querySelector<HTMLInputElement>('input[name=item]:checked');
  const value = recipientInput.value.trim();
  const valid = isAddress(value);
  recipientInput.setAttribute('aria-invalid', String(!valid));
  el('recipient-error').hidden = valid;
  el('recipient-error').textContent = 'Enter a BSC address: 0x followed by 40 characters, with a valid checksum.';
  if (!valid || !selected) return recipientInput.focus();

  const recipient = getAddress(value);
  const amount = formatUnits(BigInt(selected.dataset.zat ?? '0'), 8);
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(8))).slice(2);
  const memo = buildMemo({ itemId: Number(selected.value), recipient, nonce });
  request = { to: config.merchant, amount, memo };

  el('t-amount').textContent = `${amount} TAZ`;
  el('t-memo').textContent = memo;
  el('t-pass').textContent = selected.dataset.name ?? '';
  el('t-owner').textContent = recipient;
  el('t-token').textContent = 'Waiting for your payment';
  el('stamp').hidden = true;
  el('m-address').textContent = request.to;
  el('m-amount').textContent = amount;
  el('m-memo').textContent = memo;
  el<HTMLAnchorElement>('m-uri').href = paymentUri(request);
  el('pay-status').textContent = '';
  noirButton.disabled = false;
  reveal(el('pay'));
  el('pay').scrollIntoView({ block: 'nearest' });
  watchMint(reader, memo);
}

async function onNoir(): Promise<void> {
  if (!request) return;
  noirButton.disabled = true;
  el('pay-status').textContent = 'Approve the payment in Noir Wallet. Building the shielded proof can take a minute.';
  try {
    const txid = await payWithNoir(request);
    el('pay-status').textContent = `Sent. Zcash transaction ${txid}. The pass appears after one confirmation, about two minutes.`;
  } catch (error) {
    el('pay-status').textContent = message(error);
    noirButton.disabled = false;
  }
}

async function start(): Promise<void> {
  startSmoothScroll();
  submit.disabled = true;
  const config = loadConfig();
  if (!config) {
    notice('Ordering is off on this page: the testnet pass contract is not deployed yet. The source and setup steps are on GitHub at irham3/zatgate.');
    return;
  }
  const reader = passReader(config);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    createOrder(config, reader);
  });
  noirButton.addEventListener('click', () => void onNoir());
  document.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[data-copy]');
    if (!button) return;
    void navigator.clipboard.writeText(el(button.dataset.copy ?? '').textContent ?? '').then(() => {
      button.textContent = 'Copied';
      window.setTimeout(() => (button.textContent = 'Copy'), 1500);
    });
  });
  try {
    renderItems(await reader.prices());
    submit.disabled = false;
  } catch (error) {
    notice(`Could not read prices from BSC testnet. Reload to retry. ${message(error)}`);
  }
}

void start();
