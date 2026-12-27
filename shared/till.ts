import type { Hex } from 'viem';
import { parseMemo } from './memo.ts';

/** What the hosted watcher and the checkout page say to each other. */
export type Closed = 'setup' | 'key' | 'gas' | 'busy' | 'network';

export type TillStatus = { open: true; merchant: string; contract: string } | { open: false; reason: Closed };

export type PaymentState =
  | { state: 'waiting' | 'unmatched' | 'short' | 'rejected' | 'limit' }
  | { state: 'settled'; bscTx?: Hex };

export interface PaymentReport {
  txid: string;
  memo: string;
}

export const isTxid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

const CLOSED: readonly string[] = ['setup', 'key', 'gas', 'busy', 'network'] satisfies Closed[];
const STATES: readonly string[] = ['waiting', 'unmatched', 'short', 'rejected', 'limit'];
const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? { ...value } : {});

/** The watcher's answer to "do you take payments?", or null when it is not one. */
export function parseStatus(value: unknown): TillStatus | null {
  const { open, merchant, contract, reason } = record(value);
  if (open === true && typeof merchant === 'string' && typeof contract === 'string') return { open, merchant, contract };
  return open === false && typeof reason === 'string' && CLOSED.includes(reason) ? { open, reason: reason as Closed } : null;
}

/** The watcher's answer about one payment, or null when it is not one. */
export function parsePayment(value: unknown): PaymentState | null {
  const { state, bscTx } = record(value);
  if (state === 'settled') return typeof bscTx === 'string' && /^0x[0-9a-f]{64}$/i.test(bscTx) ? { state, bscTx: bscTx as Hex } : { state };
  return typeof state === 'string' && STATES.includes(state) ? { state: state as 'waiting' } : null;
}

/** Reports come from strangers, so anything that is not exactly a transaction id and an order memo is refused. */
export function parseReport(value: unknown): PaymentReport | null {
  if (typeof value !== 'object' || value === null) return null;
  const { txid, memo } = value as Record<string, unknown>;
  return isTxid(txid) && typeof memo === 'string' && parseMemo(memo) ? { txid, memo } : null;
}
