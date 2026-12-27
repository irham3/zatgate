import type { Hex } from 'viem';
import { isTxid, type PaymentReport, type PaymentState } from '../../shared/till.ts';
import { paymentUri, type PaymentRequest } from '../../shared/uri.ts';
import { el } from './dom.ts';
import { fieldError, fold, say } from './motion.ts';
import { reportPayment } from './till.ts';
import { NoWallet, payWithNoir, WalletProblem } from './zcash.ts';

const ASK_AGAIN_MS = 20_000;

const ANSWERS: Record<Exclude<PaymentState['state'], 'settled'>, string> = {
  waiting: 'Looking for the payment. One Zcash confirmation takes a minute or two, and this page keeps checking. If nothing happens within ten minutes, check the id.',
  unmatched: 'That transaction does not carry this order. Check the id, and that the memo was copied whole.',
  short: 'The payment is below the price, so no pass is minted. It is not refunded automatically.',
  rejected: 'The contract refused this order, so no pass is minted. The address may be a contract that takes no passes.',
  limit: 'The watcher is busy. This page asks again by itself.',
};
const KEEPS_ASKING: readonly PaymentState['state'][] = ['waiting', 'limit'];

const noir = el<HTMLButtonElement>('noir');
const txid = el<HTMLInputElement>('txid');
const noirLine = el('noir-status');
const txidLine = el('txid-status');

/** The wallet may have sent the money before it failed, so an unknown failure must not invite a second payment. */
function walletMessage(error: unknown): string {
  if (error instanceof WalletProblem) return error.message;
  console.error('Noir Wallet', error);
  return 'Noir Wallet stopped before it gave a transaction id. If its activity shows the payment, paste the id from there. If not, nothing was sent and you can try again.';
}

interface Hooks {
  /** The buyer has named a transaction. It is worth remembering across a reload. */
  onReported: (txid: string) => void;
  /** The watcher says the pass is minted. */
  onSettled: (bscTx: Hex | undefined) => void;
  /** The wallet has the order and may be sending the money. */
  onPaying: (busy: boolean) => void;
  /** Brings this part of the page into view. */
  reveal: () => void;
}

/** The part of the page where one written order gets paid. */
export function openDesk({ onReported, onSettled, onPaying, reveal }: Hooks) {
  const receipt = el<HTMLAnchorElement>('receipt');
  const contractPage = receipt.href;
  let request: PaymentRequest | null = null;
  /** The transaction the buyer named last. Answers about an earlier one are dropped. */
  let asked = '';
  let timer: number | undefined;

  /** Swaps the ways to pay for the result, so nobody pays the same order twice. */
  function setPaid(paid: boolean, text: string): void {
    window.clearTimeout(timer);
    // The button that has the focus is about to fold away.
    const wasHere = paid && el('pay').contains(document.activeElement);
    el('pay-verb').textContent = paid ? 'Paid' : 'Pay';
    say(el('pay-done'), text);
    fold(el('ways'), !paid);
    fold(el('other'), !paid);
    receipt.hidden = !paid;
    if (!wasHere) return;
    receipt.focus({ preventScroll: true });
    reveal();
  }

  /** `line` is next to the button that asked, so the answer appears there. */
  async function follow(report: PaymentReport, line: HTMLElement): Promise<void> {
    const stale = (): boolean => request?.memo !== report.memo || asked !== report.txid;
    window.clearTimeout(timer);
    let state: PaymentState['state'] = 'waiting';
    try {
      const answer = await reportPayment(report);
      if (stale()) return;
      state = answer.state;
      if (answer.state === 'settled') {
        setPaid(true, 'The watcher has settled this payment.');
        onSettled(answer.bscTx);
        return;
      }
      say(line, ANSWERS[answer.state]);
    } catch (error) {
      console.error('Payment report', error);
      if (stale()) return;
      say(line, 'The watcher did not answer. Your order is kept, and this page asks again by itself. Do not pay twice.');
    }
    if (KEEPS_ASKING.includes(state)) timer = window.setTimeout(() => void follow(report, line), ASK_AGAIN_MS);
  }

  function report(id: string, line: HTMLElement): void {
    if (!request) return;
    asked = id;
    onReported(id);
    say(line, ANSWERS.waiting);
    void follow({ txid: id, memo: request.memo }, line);
  }

  async function payFromNoir(): Promise<void> {
    const order = request;
    if (!order) return;
    noir.disabled = true;
    onPaying(true);
    fold(el('get-noir'), false);
    say(noirLine, 'Approve the payment in Noir Wallet. Building the private proof can take a minute.');
    try {
      const id = await payWithNoir(order);
      if (request !== order) return;
      txid.value = id;
      report(id, noirLine);
    } catch (error) {
      if (request !== order) return;
      say(noirLine, walletMessage(error));
      fold(el('get-noir'), error instanceof NoWallet);
      noir.disabled = false;
    } finally {
      onPaying(false);
    }
  }

  noir.addEventListener('click', () => void payFromNoir());
  txid.addEventListener('input', () => fieldError(txid, el('txid-error'), ''));
  el('paid').addEventListener('submit', (event) => {
    event.preventDefault();
    const id = txid.value.trim().toLowerCase();
    if (isTxid(id)) {
      report(id, txidLine);
    } else {
      fieldError(txid, el('txid-error'), 'A Zcash transaction id has 64 characters, 0 to 9 and a to f.');
      txid.focus();
    }
  });

  return {
    show(next: PaymentRequest, knownTxid?: string): void {
      request = next;
      receipt.href = contractPage;
      el('pay-amount').textContent = `${next.amount} TAZ`;
      el('m-address').textContent = next.to;
      el('m-amount').textContent = next.amount;
      el('m-memo').textContent = next.memo;
      el<HTMLAnchorElement>('m-uri').href = paymentUri(next);
      noirLine.textContent = '';
      txidLine.textContent = '';
      setPaid(false, '');
      txid.value = knownTxid ?? '';
      noir.disabled = Boolean(knownTxid);
      fold(el('pay'), true);
      if (knownTxid) report(knownTxid, txidLine);
    },
    /** The contract holds the pass. */
    paid(text: string): void {
      setPaid(true, text);
    },
    close(): void {
      request = null;
      window.clearTimeout(timer);
      fieldError(txid, el('txid-error'), '');
      fold(el('pay'), false);
    },
  };
}
