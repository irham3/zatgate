import { DurableObject } from 'cloudflare:workers';
import { getAddress, isHex, parseEther, type Hex } from 'viem';
import { orderRef } from '../shared/memo.ts';
import type { PaymentReport, PaymentState, TillStatus } from '../shared/till.ts';
import { paymentsIn, type Note, type Payment } from '../watcher/payments.ts';
import { createSettler, type Journal } from '../watcher/settle.ts';
import { createLimiter } from './limits.ts';
import { initSync, merchantAddress, read } from './reader/pkg/zec_reader.js';
import readerModule from './reader/pkg/zec_reader_bg.wasm';
import { fetchMined, fetchTransaction } from './zcash.ts';

export interface Env {
  TILL: DurableObjectNamespace<Till>;
  /** Secrets. Missing until the owner deploys them, and the till then stays closed. */
  ZEC_UFVK?: string;
  ATTESTER_PRIVATE_KEY?: string;
  PASS_ADDRESS: string;
  BSC_RPC_URLS: string;
  LIGHTWALLETD_URL: string;
  EXPLORER_URL: string;
  ALLOWED_ORIGINS: string;
  CONFIRMATIONS: string;
  DAILY_LIMIT: string;
}

interface Waiting extends PaymentReport {
  since: number;
  next: number;
  /** False while neither Zcash source knows the transaction. */
  seen: boolean;
}

/** 'unseen' stays inside: the buyer is told 'waiting', because a fresh transaction takes a moment to spread. */
type Result = PaymentState | { state: 'unseen' };

interface Keys {
  viewingKey: string;
  merchant: string;
  settler: ReturnType<typeof createSettler>;
}

const MINUTE = 60_000;
const STATUS_MS = MINUTE;
/** A Zcash transaction that is not mined within 40 blocks expires, so nothing is worth waiting for after two hours. */
const GIVE_UP_MS = 120 * MINUTE;
const GIVE_UP_UNSEEN_MS = 10 * MINUTE;
const MAX_WAITING = 200;
const RETRIES_PER_ALARM = 5;
const MIN_BALANCE = parseEther('0.0001');
const WAITING = 'waiting ';
const SENT = 'sent ';

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * The hosted watcher. One instance handles every payment, so two reports can never race for the
 * same nonce, and the limits hold for the whole site.
 */
export class Till extends DurableObject<Env> {
  private readonly allow = createLimiter({ perVisitor: 90, total: 900, windowMs: 10 * MINUTE });
  private readonly allowWaiting = createLimiter({ perVisitor: 10, total: Infinity, windowMs: GIVE_UP_MS });
  private keys: Keys | null = null;
  private status: { value: Promise<TillStatus>; until: number } | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  /** Whether a payment made now would be settled. Checked at most once a minute. */
  getStatus(): Promise<TillStatus> {
    const now = Date.now();
    if (!this.status || this.status.until <= now) this.status = { value: this.checkStatus(), until: now + STATUS_MS };
    return this.status.value;
  }

  async report({ txid, memo }: PaymentReport, visitor: string): Promise<PaymentState> {
    if (!this.allow(visitor)) return { state: 'limit' };
    const key = `${WAITING}${txid} ${orderRef(memo)}`;
    const result = await this.tryPayment({ txid, memo });
    if (result.state === 'waiting' || result.state === 'limit' || result.state === 'unseen') {
      await this.remember(key, { txid, memo }, result.state !== 'unseen', visitor);
    } else await this.ctx.storage.delete(key);
    return result.state === 'unseen' ? { state: 'waiting' } : result;
  }

  /** Finishes payments whose buyer has closed the page. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    const waiting = await this.ctx.storage.list<Waiting>({ prefix: WAITING });
    const due = [...waiting].filter(([, { next }]) => next <= now).slice(0, RETRIES_PER_ALARM);
    for (const [key, entry] of due) {
      const { state } = await this.tryPayment(entry);
      const age = now - entry.since;
      const seen = entry.seen || state !== 'unseen';
      const open = state === 'waiting' || state === 'unseen';
      const again = (open && age < (seen ? GIVE_UP_MS : GIVE_UP_UNSEEN_MS)) || state === 'limit';
      if (again) await this.ctx.storage.put(key, { ...entry, seen, next: now + Math.max(MINUTE, age / 4) });
      else await this.ctx.storage.delete(key);
    }
    const left = await this.ctx.storage.list<Waiting>({ prefix: WAITING });
    if (left.size) await this.ctx.storage.setAlarm(Math.max(now + 1000, Math.min(...[...left.values()].map(({ next }) => next))));
  }

  private open(): Keys | null {
    if (this.keys) return this.keys;
    const { ZEC_UFVK: viewingKey, ATTESTER_PRIVATE_KEY: attesterKey, PASS_ADDRESS, BSC_RPC_URLS } = this.env;
    if (!viewingKey || !isHex(attesterKey)) return null;
    initSync({ module: readerModule });
    this.keys = {
      viewingKey,
      merchant: merchantAddress(viewingKey),
      settler: createSettler({ rpcUrls: BSC_RPC_URLS.split(','), contract: getAddress(PASS_ADDRESS), attesterKey, journal: this.journal }),
    };
    return this.keys;
  }

  private async checkStatus(): Promise<TillStatus> {
    try {
      const keys = this.open();
      if (!keys) return { open: false, reason: 'setup' };
      const [attester, balance, left] = await Promise.all([keys.settler.attester(), keys.settler.balance(), this.settlementsLeft()]);
      if (attester !== keys.settler.address) return { open: false, reason: 'key' };
      if (balance < MIN_BALANCE) return { open: false, reason: 'gas' };
      if (left <= 0) return { open: false, reason: 'busy' };
      return { open: true, merchant: keys.merchant, contract: this.env.PASS_ADDRESS };
    } catch (error) {
      console.error('status check failed:', message(error));
      return { open: false, reason: 'network' };
    }
  }

  private async tryPayment(report: PaymentReport): Promise<Result> {
    try {
      const payment = await this.findPayment(report);
      return typeof payment === 'string' ? { state: payment } : await this.inTurn(() => this.settle(payment));
    } catch (error) {
      // Every failure here can pass: a server is down, or gas has run out. The alarm tries again.
      console.error('payment check failed:', message(error));
      return { state: 'waiting' };
    }
  }

  /** The caller must know the memo. Otherwise anyone could ask which Zcash transactions paid this merchant. */
  private async findPayment({ txid, memo }: PaymentReport): Promise<Payment | 'waiting' | 'unseen' | 'unmatched'> {
    const keys = this.open();
    if (!keys) return 'waiting';
    const [raw, mined] = await Promise.all([fetchTransaction(this.env.LIGHTWALLETD_URL, txid), fetchMined(this.env.EXPLORER_URL, txid)]);
    if (!raw && !mined) return 'unseen';
    if (!raw || !mined || raw.height !== mined.height || mined.confirmations < Number(this.env.CONFIRMATIONS)) return 'waiting';
    const found = JSON.parse(read(keys.viewingKey, raw.bytes, raw.height)) as { txid: string; notes: { zat: string; memo: string }[] };
    if (found.txid !== txid) throw new Error('the Zcash server returned another transaction');
    const notes = found.notes.map((note): Note => ({ memo: note.memo, zat: BigInt(note.zat) }));
    return paymentsIn(txid, notes).find((payment) => payment.orderRef === orderRef(memo)) ?? 'unmatched';
  }

  private async settle(payment: Payment): Promise<PaymentState> {
    const keys = this.open();
    if (!keys) return { state: 'waiting' };
    if ((await this.settlementsLeft()) <= 0) return { state: 'limit' };
    const outcome = await keys.settler.settle(payment);
    if (outcome.state === 'known') return { state: 'settled' };
    if (outcome.state === 'settled') return { state: 'settled', bscTx: outcome.bscTx };
    return { state: outcome.state };
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /** Payments that are left out here still settle while their page is open, because the page keeps asking. */
  private async remember(key: string, report: PaymentReport, seen: boolean, visitor: string): Promise<void> {
    const waiting = await this.ctx.storage.list<Waiting>({ prefix: WAITING });
    const known = waiting.get(key);
    if (known) {
      if (seen && !known.seen) await this.ctx.storage.put(key, { ...known, seen });
      return;
    }
    if (!this.allowWaiting(visitor)) return;
    if (waiting.size >= MAX_WAITING) {
      const [oldest] = [...waiting].filter(([, entry]) => !entry.seen).sort(([, a], [, b]) => a.since - b.since);
      if (!oldest) return;
      await this.ctx.storage.delete(oldest[0]);
    }
    const now = Date.now();
    await this.ctx.storage.put(key, { ...report, since: now, next: now + MINUTE, seen } satisfies Waiting);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + MINUTE);
  }

  private async settlementsLeft(): Promise<number> {
    const used = await this.ctx.storage.get<{ day: string; count: number }>('settlements');
    return Number(this.env.DAILY_LIMIT) - (used?.day === today() ? used.count : 0);
  }

  /** Survives a restart. Every transaction counts against the day as it is sent, also when it fails later. */
  private readonly journal: Journal = {
    get: (paymentId) => this.ctx.storage.get<Hex>(`${SENT}${paymentId}`),
    set: async (paymentId, bscTx) => {
      const count = Number(this.env.DAILY_LIMIT) - (await this.settlementsLeft()) + 1;
      await this.ctx.storage.put({ [`${SENT}${paymentId}`]: bscTx, settlements: { day: today(), count } });
    },
  };
}

const today = (): string => new Date().toISOString().slice(0, 10);
