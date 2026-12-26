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

/** Reports come from strangers, so anything that is not exactly a transaction id and an order memo is refused. */
export function parseReport(value: unknown): PaymentReport | null {
  if (typeof value !== 'object' || value === null) return null;
  const { txid, memo } = value as Record<string, unknown>;
  return isTxid(txid) && typeof memo === 'string' && parseMemo(memo) ? { txid, memo } : null;
}
