import { parseMemo, type Order } from '../../shared/memo.ts';
import { isTxid } from '../../shared/till.ts';

const KEY = 'zatgate-order';

export interface SavedOrder extends Order {
  memo: string;
  txid?: string;
}

/** The open order stays in this browser, so a reload in the middle of a payment loses nothing. */
export function saveOrder(memo: string, txid?: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ memo, txid }));
  } catch {
    // Private windows may refuse storage. The order then lives as long as the page.
  }
}

export function savedOrder(): SavedOrder | null {
  try {
    const { memo, txid } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const order = typeof memo === 'string' ? parseMemo(memo) : null;
    return order && { ...order, memo: String(memo), ...(isTxid(txid) ? { txid } : {}) };
  } catch {
    return null;
  }
}

export function forgetOrder(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
